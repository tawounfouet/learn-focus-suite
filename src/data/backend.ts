import * as mock from "@/data/api";
import { httpApi } from "@/data/http";
import { isLiveApi } from "@/lib/runtime";

/**
 * Couche de données utilisée par les hooks : la maquette locale (`VITE_API=mock`, par défaut)
 * ou l'API réelle (`VITE_API=http`). Les deux exposent les mêmes fonctions.
 */
export const api: typeof httpApi = isLiveApi ? httpApi : mock;
