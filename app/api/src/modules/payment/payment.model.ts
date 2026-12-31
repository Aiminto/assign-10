import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export type PaymentMethod =
  | "cash_on_delivery"
  | "bkash"
  | "nagad"
  | "rocket"
  | "bank_transfer"
  | "card";

export type PaymentStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled"
  | "refunded"
  | "partially_refunded";

export interface Payment {
  _id?: ObjectId;

  // References
  userId: ObjectId;
  orderId: ObjectId;

  // Payment information
  transactionId: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;

  // Amount (store in smallest currency unit)
  amount: number;
  currency: "BDT" | "USD";

  // Gateway information
  gateway?: {
    name: string;
    transactionId?: string;
    paymentReference?: string;
    responseCode?: string;
    responseMessage?: string;
  };

  // Additional information
  payerPhone?: string;
  description?: string;

  // Refund information
  refund?: {
    amount: number;
    reason?: string;
    refundedAt?: Date;
    transactionId?: string;
  };

  // Timestamps
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export const paymentsCollection = db.collection<Payment>("payments")