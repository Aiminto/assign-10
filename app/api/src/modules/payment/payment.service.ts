import { paymentsCollection } from "./payment.model.ts"

const loadAllPaments = async()=>{
    const cursor = paymentsCollection.find()
    const result = await cursor.toArray()
    return result
}

export default{
    loadAllPaments
}