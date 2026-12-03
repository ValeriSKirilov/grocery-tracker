from collections import defaultdict
from datetime import timedelta

from models import Category, PriceRecord, Product, Settlement
from schemas import BasketOptimizeRequest
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session


def get_settlements(db: Session):
    statement = select(Settlement)
    return list(db.scalars(statement).all())


def get_categories(db: Session):
    statement = select(Category)
    return list(db.scalars(statement).all())


def get_chains(db: Session):
    statement = select(Product.chain_name).distinct()
    return list(db.scalars(statement).all())


def get_products(
    db: Session,
    ekatte_code: str | None = None,
    chain: str | None = None,
    category_id: int | None = None,
    promo_only: bool = False,
):
    latest_date_query = select(func.max(PriceRecord.date))
    if ekatte_code:
        latest_date_query = latest_date_query.where(
            PriceRecord.ekatte_code == ekatte_code
        )
    latest_date_query = latest_date_query.scalar_subquery()

    ranked_products = (
        select(
            Product.id.label("product_id"),
            Product.name,
            Product.chain_name,
            Product.category_id,
            PriceRecord.store_address.label("store_address"),
            PriceRecord.regular_price,
            PriceRecord.promo_price,
            PriceRecord.effective_price,
            PriceRecord.date,
            func.row_number()
            .over(
                partition_by=Product.id,
                order_by=(
                    PriceRecord.effective_price.asc(),
                    PriceRecord.store_address.asc(),
                ),
            )
            .label("location_rank"),
        )
        .join(PriceRecord, Product.id == PriceRecord.product_id)
        .where(PriceRecord.date == latest_date_query)
    )

    if ekatte_code:
        ranked_products = ranked_products.where(PriceRecord.ekatte_code == ekatte_code)
    if chain:
        ranked_products = ranked_products.where(Product.chain_name == chain)
    if category_id:
        ranked_products = ranked_products.where(Product.category_id == category_id)
    if promo_only:
        ranked_products = ranked_products.where(PriceRecord.promo_price.isnot(None))

    ranked = ranked_products.subquery()
    statement = (
        select(
            ranked.c.product_id,
            ranked.c.name,
            ranked.c.chain_name,
            ranked.c.category_id,
            ranked.c.store_address,
            ranked.c.regular_price,
            ranked.c.promo_price,
            ranked.c.effective_price,
            ranked.c.date,
        )
        .where(ranked.c.location_rank == 1)
        .order_by(ranked.c.category_id, ranked.c.name, ranked.c.chain_name)
    )

    return db.execute(statement).mappings().all()


def optimize_basket(db: Session, payload: BasketOptimizeRequest):
    if not payload.items:
        return {"ekatte_code": payload.ekatte_code, "rankings": []}

    requested_cat_ids = {item.category_id for item in payload.items}
    requested_prod_ids = {
        item.product_id for item in payload.items if item.product_id is not None
    }

    latest_date_subq = (
        select(func.max(PriceRecord.date))
        .where(PriceRecord.ekatte_code == payload.ekatte_code)
        .scalar_subquery()
    )

    filter_cond = Product.category_id.in_(requested_cat_ids)
    if requested_prod_ids:
        filter_cond = or_(filter_cond, Product.id.in_(requested_prod_ids))

    statement = (
        select(
            Product.id.label("product_id"),
            Product.name.label("product_name"),
            Product.chain_name,
            Product.category_id,
            PriceRecord.regular_price,
            PriceRecord.promo_price,
            PriceRecord.effective_price,
        )
        .join(PriceRecord, Product.id == PriceRecord.product_id)
        .where(PriceRecord.ekatte_code == payload.ekatte_code)
        .where(PriceRecord.date == latest_date_subq)
        .where(filter_cond)
    )

    records = db.execute(statement).mappings().all()

    chains_data = defaultdict(list)
    for r in records:
        chains_data[r.chain_name].append(r)

    price_key = (
        (lambda x: x.effective_price)
        if payload.include_promos
        else (lambda x: x.regular_price)
    )

    rankings = []

    for chain_name, items in chains_data.items():
        categories_in_chain = defaultdict(list)
        products_in_chain = defaultdict(list)
        for item in items:
            categories_in_chain[item.category_id].append(item)
            products_in_chain[item.product_id].append(item)

        total_cost = 0.0
        total_savings = 0.0
        matched_items = []
        complete = True

        for req_item in payload.items:
            cat_id = req_item.category_id
            qty = req_item.qty
            pinned_pid = req_item.product_id
            pinned_chain = req_item.chain_name

            chosen_item = None
            match_type = "category_cheapest"

            if pinned_pid is not None and (
                pinned_chain is None or pinned_chain == chain_name
            ):
                exact_records = products_in_chain.get(pinned_pid)
                if exact_records:
                    chosen_item = min(exact_records, key=price_key)
                    match_type = "exact_product"

            if chosen_item is None:
                cat_items = categories_in_chain.get(cat_id)
                if not cat_items:
                    complete = False
                    break
                chosen_item = min(cat_items, key=price_key)
                match_type = (
                    "category_vs_specific"
                    if pinned_pid is not None
                    else "category_cheapest"
                )

            chosen_price = (
                chosen_item.effective_price
                if payload.include_promos
                else chosen_item.regular_price
            )

            line_total = float(chosen_price) * qty
            savings = float(chosen_item.regular_price - chosen_price) * qty

            total_cost += line_total
            total_savings += savings

            matched_items.append(
                {
                    "category_id": cat_id,
                    "product_id": chosen_item.product_id,
                    "product_name": chosen_item.product_name,
                    "qty": qty,
                    "unit_regular_price": float(chosen_item.regular_price),
                    "unit_promo_price": float(chosen_item.promo_price)
                    if chosen_item.promo_price is not None
                    else None,
                    "line_total": round(line_total, 2),
                    "item_key": req_item.item_key
                    or (f"p:{pinned_pid}" if pinned_pid is not None else f"c:{cat_id}"),
                    "match_type": match_type,
                    "requested_product_id": pinned_pid,
                    "requested_chain_name": pinned_chain,
                }
            )

        if not complete:
            continue

        rankings.append(
            {
                "chain_name": chain_name,
                "total_cost": round(total_cost, 2),
                "total_promo_savings": round(total_savings, 2),
                "matched_items": matched_items,
            }
        )

    rankings.sort(key=lambda x: x["total_cost"])

    return {"ekatte_code": payload.ekatte_code, "rankings": rankings}


def get_product_history(db: Session, product_id: int, ekatte_code: str):
    statement = (
        select(
            Product.name,
            Product.chain_name,
            PriceRecord.store_address,
            PriceRecord.date,
            PriceRecord.regular_price,
            PriceRecord.promo_price,
            PriceRecord.effective_price,
        )
        .join(Product, Product.id == PriceRecord.product_id)
        .where(PriceRecord.product_id == product_id)
        .where(PriceRecord.ekatte_code == ekatte_code)
        .order_by(PriceRecord.date.asc(), PriceRecord.store_address.asc())
    )
    all_records = db.execute(statement).mappings().all()

    if not all_records:
        return None

    latest_date = max(record.date for record in all_records)
    latest_record = min(
        (record for record in all_records if record.date == latest_date),
        key=lambda record: (record.effective_price, record.store_address),
    )
    latest_store_address = latest_record.store_address
    records = [r for r in all_records if r.store_address == latest_store_address]

    fake_discount_warning = False
    latest = records[-1]

    if latest.promo_price is not None:
        promo_start_idx = len(records) - 1
        while (
            promo_start_idx > 0 and records[promo_start_idx - 1].promo_price is not None
        ):
            promo_start_idx -= 1

        promo_start_date = records[promo_start_idx].date
        baseline_date = promo_start_date - timedelta(days=7)

        prices_in_7d_window = [
            r.regular_price
            for r in records
            if baseline_date <= r.date < promo_start_date
        ]
        prices_before_window = [
            r.regular_price for r in records if r.date < baseline_date
        ]

        if (
            prices_in_7d_window
            and prices_before_window
            and max(prices_in_7d_window) > prices_before_window[-1]
        ):
            fake_discount_warning = True

    return {
        "product_id": product_id,
        "product_name": records[0].name,
        "chain_name": records[0].chain_name,
        "store_address": latest_store_address,
        "dates": [str(r.date) for r in records],
        "regular_prices": [float(r.regular_price) for r in records],
        "promo_prices": [
            float(r.promo_price) if r.promo_price is not None else None for r in records
        ],
        "fake_discount_warning": fake_discount_warning,
    }
