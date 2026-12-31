import { ObjectId } from "mongodb";
import { db } from "../../config/db.ts";

export interface product {
  _id?: ObjectId;
  name: string;
  slug: string;
  image: string;
  description?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export const productCollection = db.collection<product>("product")