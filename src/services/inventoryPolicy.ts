import type { Product } from '../types';

export const isInventoryProduct = (product: Pick<Product, 'category'>) => typeof product.category === 'string' && product.category.trim().length > 0 && product.category.trim().length <= 60;
export const isFrameProduct = (product: Pick<Product, 'category'>) => ['frames', 'sunglasses'].includes(product.category.trim().toLowerCase());
