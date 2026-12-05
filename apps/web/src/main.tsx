import './index.css';

// dineos.scaleagee.com is the DineOS product site (Apply form); every other address is a restaurant.
// Each side loads only its own code, so the restaurant app has no product pages and the product site has no restaurant routes.
const PRODUCT_HOST = (import.meta.env.VITE_PRODUCT_HOST ?? (import.meta.env.DEV ? 'dineos.localhost' : 'dineos.scaleagee.com')).toLowerCase();

if (location.hostname.toLowerCase() === PRODUCT_HOST) import('./product/main');
else import('./app');
