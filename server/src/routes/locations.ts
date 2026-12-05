import { Router } from "express";
import {
  reverseLocation,
  searchLocations,
} from "../controllers/locationsController.js";
import { requireAuth } from "../middleware/auth.js";

const locationsRouter = Router();

locationsRouter.get("/search", requireAuth, searchLocations);
locationsRouter.get("/reverse", requireAuth, reverseLocation);

export default locationsRouter;
