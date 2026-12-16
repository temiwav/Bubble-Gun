import { Router } from 'express';
import { productListQuerySchema } from '@bubblerush/shared';
import { validate } from '../../middleware/validate.js';
import type { CatalogueService } from './catalogue.service.js';

export function createCatalogueRouter(catalogue: CatalogueService): Router {
  const router = Router();

  router.get('/categories', async (_req, res) => {
    res.json({ data: await catalogue.listCategories() });
  });

  router.get('/products', validate({ query: productListQuerySchema }), async (_req, res) => {
    const query = res.locals.validated!.query as Parameters<typeof catalogue.listProducts>[0];
    res.json({ data: await catalogue.listProducts(query) });
  });

  router.get('/products/:slug', async (req, res) => {
    res.json({ data: await catalogue.getProduct(req.params.slug) });
  });

  return router;
}
