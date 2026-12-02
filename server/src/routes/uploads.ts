import { Router } from "express";
import { signUpload } from "../lib/cloudinary";
import { asyncHandler, currentUser } from "../lib/http";
import { requireAuth } from "../middleware/auth";

export const uploadsRouter = Router();

uploadsRouter.post(
  "/sign",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = currentUser(req);
    res.json({ data: signUpload(`krishi/${user.role.toLowerCase()}`) });
  }),
);
