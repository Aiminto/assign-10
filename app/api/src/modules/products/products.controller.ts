import type { Request, Response } from "express"
import productsServerce from "./products.serverce.ts"


const  getAllProducts =async(req:Request, res:Response)=>{
    const product = await productsServerce.loadAllProducts()
    res.send({data:product})
}

export default {
    getAllProducts
}