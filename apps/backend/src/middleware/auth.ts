import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

export function requireOwner(secret: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    try {
      jwt.verify(token, secret);
      next();
    } catch {
      res.status(401).json({ error: "unauthorized" });
    }
  };
}
