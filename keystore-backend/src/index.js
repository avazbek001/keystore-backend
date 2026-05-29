export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    
    // CORS headers
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };
    
    // OPTIONS (preflight)
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers });
    }
    
    // ========== TEST ==========
    if (url.pathname === '/api/test') {
      return Response.json({ message: 'Backend ishlayapti!' }, { headers });
    }
    
    // ========== PRODUCTS ==========
    if (url.pathname === '/api/products') {
      const products = [
        { id: 1, name: 'Razer BlackWidow V4', price: 899000, category: 'Klaviatura', image: 'https://images.unsplash.com/photo-1618384887929-16ec33b9e5f1?w=400' },
        { id: 2, name: 'Logitech G502 Hero', price: 549000, category: 'Mishka', image: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=400' },
        { id: 3, name: 'HyperX Cloud II', price: 899000, category: 'Quloqchin', image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400' },
        { id: 4, name: 'Samsung Odyssey G5', price: 2499000, category: 'Monitor', image: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=400' }
      ];
      return Response.json(products, { headers });
    }
    
    // ========== PRODUCTS BY CATEGORY ==========
    if (url.pathname === '/api/products' && url.searchParams.has('category')) {
      const category = url.searchParams.get('category');
      const products = [
        { id: 1, name: 'Razer BlackWidow V4', price: 899000, category: 'Klaviatura', image: 'https://images.unsplash.com/photo-1618384887929-16ec33b9e5f1?w=400' },
        { id: 2, name: 'Logitech G502 Hero', price: 549000, category: 'Mishka', image: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=400' }
      ];
      const filtered = products.filter(p => p.category === category);
      return Response.json(filtered, { headers });
    }
    
    // ========== LOGIN ==========
    if (url.pathname === '/api/login' && request.method === 'POST') {
      const { email, password } = await request.json();
      if (email === 'admin1@keystore.uz' && password === 'admin123') {
        return Response.json({ token: 'fake-token', user: { email, role: 'admin' } }, { headers });
      }
      return Response.json({ error: 'Invalid credentials' }, { status: 401, headers });
    }
    
    // ========== 404 ==========
    return new Response('Not Found', { status: 404, headers });
  }
};