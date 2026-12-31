import { Router } from "express";
import { productsRouter } from "../modules/products/products.routes.ts";
import availabilityRouter from "../modules/availability/availability.route.ts";
import { paymentRouter } from "../modules/payment/payment.routes.ts";

const router = Router()
router.use('/products', productsRouter)
router.use('/payment',paymentRouter)
router.use('/availability', availabilityRouter)

export default router;