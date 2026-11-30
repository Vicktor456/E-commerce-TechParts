from backend.database import mongo_client, service_database


def backfill_history(catalog, purchases):
    """Recover missing fields in purchases made before checkout saved product details."""
    changed = 0
    missing_fields = {"$or": [
        {"nome": {"$exists": False}}, {"preco_unitario": {"$exists": False}},
    ]}
    carts = purchases.carrinhos.find({
        "status": "concluido", "itens": {"$elemMatch": missing_fields},
    }, {"itens": 1, "encerrado_em": 1})
    for cart in carts:
        updated_items = []
        for item in cart["itens"]:
            restored = dict(item)
            if "nome" not in item or "preco_unitario" not in item:
                product = catalog.produtos.find_one({"codigo": item["produto_id"]}, {"nome": 1})
                if product is not None:
                    if "nome" not in item:
                        restored.update(nome=product["nome"], nome_recuperado=True)
                    if "preco_unitario" not in item:
                        event = catalog.historico_precos.find_one({
                            "produto_id": product["_id"], "registrado_em": {"$lte": cart["encerrado_em"]},
                        }, {"preco": 1}, sort=[("registrado_em", -1), ("_id", -1)])
                        if event is not None:
                            restored.update(preco_unitario=event["preco"], preco_recuperado=True)
            updated_items.append(restored)
        if updated_items != cart["itens"]:
            result = purchases.carrinhos.update_one(
                {"_id": cart["_id"], "status": "concluido", "itens": cart["itens"]},
                {"$set": {"itens": updated_items}},
            )
            changed += result.modified_count
    return changed


if __name__ == "__main__":
    with mongo_client() as client:
        catalog = service_database(client, "catalogo")
        purchases = service_database(client, "compras")
        changed = backfill_history(catalog, purchases)
    print(f"Compras antigas complementadas: {changed}")
