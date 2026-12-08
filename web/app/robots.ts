import type { MetadataRoute } from "next";

// Por agora nenhuma página é indexada. Quando houver perfis reclamados e públicos,
// passar a permitir só esses (e gerar um sitemap com eles).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
