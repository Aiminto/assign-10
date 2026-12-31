
import { productCollection, type product } from "./products.model.ts";

 const loadAllProducts = async():Promise<product[]>=>{

    const cursor = productCollection.find()
    return cursor.toArray();
}

export default{
    loadAllProducts
}

