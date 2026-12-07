import { supabase } from './supabase';
import { categories as defaultCategories, products as defaultProducts } from './data';
import { matchProductSearch } from './searchUtils';

// ==============================================================================
// In-Memory Fallback Stores for Resilient Offline / Server Operation
// Attached to globalThis to share state across Next.js API route bundles
// ==============================================================================
const globalStore = (globalThis as any);

if (!globalStore.__myShopFallbackOrders) {
  globalStore.__myShopFallbackOrders = [];
}

const DEFAULT_LOGGED_IN_CUSTOMER = {
  id: "cust_rahul_sharma",
  full_name: "Rahul Sharma",
  email: "rahul.sharma@example.com",
  phone: "+91 9876543210",
  address: "Flat 402, Green Glen Heights, Bellandur, Bengaluru, Karnataka - 560103",
  total_orders: 0,
  total_spent: 0,
  status: "active",
  created_at: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  updated_at: new Date().toISOString()
};

if (!globalStore.__myShopFallbackCustomers || globalStore.__myShopFallbackCustomers.length === 0) {
  globalStore.__myShopFallbackCustomers = [DEFAULT_LOGGED_IN_CUSTOMER];
}

// Ensure no fake seeded customers exist in memory
if (Array.isArray(globalStore.__myShopFallbackCustomers)) {
  const EXCLUDED = [
    'cust_priya_patel',
    'cust_vikram_singh',
    'cust_ananya_reddy',
    'cust_arjun_mehta',
    'priya.patel@example.com',
    'vikram.singh@example.com',
    'ananya.reddy@example.com',
    'arjun.mehta@example.com'
  ];
  globalStore.__myShopFallbackCustomers = globalStore.__myShopFallbackCustomers.filter(
    (c: any) => !EXCLUDED.includes(c.id) && !EXCLUDED.includes(c.email)
  );
}
if (!globalStore.__myShopFallbackPayments) {
  globalStore.__myShopFallbackPayments = [];
}
if (!globalStore.__myShopFallbackCoupons) {
  globalStore.__myShopFallbackCoupons = [
    {
      id: 'coup-1',
      code: 'WELCOME10',
      discount_type: 'percentage',
      discount_value: 10,
      min_order_value: 500,
      max_discount_amount: 1000,
      is_active: true,
      applicable_category: 'all',
      applicable_product_id: 'all',
      applicable_product_name: '',
      used_count: 5,
      created_at: new Date().toISOString(),
    },
    {
      id: 'coup-2',
      code: 'FESTIVAL20',
      discount_type: 'percentage',
      discount_value: 20,
      min_order_value: 1000,
      max_discount_amount: 2000,
      is_active: true,
      applicable_category: 'all',
      applicable_product_id: 'all',
      applicable_product_name: '',
      used_count: 12,
      created_at: new Date().toISOString(),
    },
    {
      id: 'coup-3',
      code: 'FLAT500',
      discount_type: 'fixed',
      discount_value: 500,
      min_order_value: 2999,
      is_active: true,
      applicable_category: 'all',
      applicable_product_id: 'all',
      applicable_product_name: '',
      used_count: 3,
      created_at: new Date().toISOString(),
    }
  ];
}
if (!globalStore.__myShopFallbackHeroSlides) {
  globalStore.__myShopFallbackHeroSlides = [
    {
      id: 'slide-1',
      title: 'iPhone 16 Pro Max',
      subtitle: 'Titanium. So strong. So light. So Pro.',
      image_url: 'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&q=80&w=1200',
      link_url: '/products',
      button_text: 'Shop Now',
      display_order: 1,
      is_active: true,
    },
    {
      id: 'slide-2',
      title: 'Mega Festival Sale',
      subtitle: 'Flat 20% OFF on all 5G Smartphones!',
      image_url: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&q=80&w=1200',
      link_url: '/products?category=mobiles',
      button_text: 'Explore Deals',
      display_order: 2,
      is_active: true,
    }
  ];
}
if (!globalStore.__myShopFallbackActivityLogs) {
  globalStore.__myShopFallbackActivityLogs = [];
}
if (!globalStore.__myShopFallbackInventoryLogs) {
  globalStore.__myShopFallbackInventoryLogs = [];
}
if (!globalStore.__myShopFallbackServiceBookings) {
  globalStore.__myShopFallbackServiceBookings = [];
}
if (!globalStore.__myShopFallbackMediaGallery) {
  globalStore.__myShopFallbackMediaGallery = [];
}

const fallbackOrders: any[] = globalStore.__myShopFallbackOrders;
const fallbackCustomers: any[] = globalStore.__myShopFallbackCustomers;
const fallbackPayments: any[] = globalStore.__myShopFallbackPayments;
const fallbackCoupons: any[] = globalStore.__myShopFallbackCoupons;
const fallbackHeroSlides: any[] = globalStore.__myShopFallbackHeroSlides;
const fallbackActivityLogs: any[] = globalStore.__myShopFallbackActivityLogs;
const fallbackInventoryLogs: any[] = globalStore.__myShopFallbackInventoryLogs;
const fallbackServiceBookings: any[] = globalStore.__myShopFallbackServiceBookings;
const fallbackMediaGallery: any[] = globalStore.__myShopFallbackMediaGallery;

// ==============================================================================
// 1. AUDIT LOGGING HELPER
// ==============================================================================
export async function logActivity(params: {
  admin_name?: string;
  admin_id?: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  details?: any;
}) {
  const logEntry = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    admin_name: params.admin_name || 'Admin',
    admin_id: params.admin_id || null,
    action: params.action,
    entity_type: params.entity_type,
    entity_id: params.entity_id || null,
    details: params.details || {},
    created_at: new Date().toISOString(),
  };

  try {
    await supabase.from('activity_logs').insert([logEntry]);
  } catch (err) {
    console.warn('Audit logging skipped / failed:', err);
  }

  fallbackActivityLogs.unshift(logEntry);
}

// ==============================================================================
// 2. CATEGORIES REPOSITORY
// ==============================================================================
export const CategoriesDB = {
  async getAll() {
    let dbCategories: any[] = [];
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .order('display_order', { ascending: true });

      if (!error && data && data.length > 0) {
        dbCategories = data;
      }
    } catch (err) {
      console.error('CategoriesDB.getAll Error:', err);
    }

    const mappedDbCategories = dbCategories.map((c) => {
      if (c.id === 'mobiles-accessories' || c.name === 'Mobiles & Accessories') {
        return {
          ...c,
          id: 'mobiles',
          name: 'Mobiles',
          sub_categories: ['Flagship Phones', '5G Phones', 'Gaming Phones', 'Budget Phones'],
        };
      }
      if (c.name === 'Fashion & Jewellery' || c.id === 'fashion-jewellery') {
        return {
          ...c,
          id: 'fashion',
          name: 'Fashion',
          sub_categories: ['Handbags & Purses', 'Watches & Chronographs', 'Fashion Accessories', 'Apparel & Bags'],
        };
      }
      return c;
    });

    const defaultList = defaultCategories.map((c, idx) => ({
      id: c.id,
      name: c.name,
      icon: c.icon,
      image_url: c.image_url,
      sub_categories: (c as any).sub_categories || [],
      is_active: true,
      display_order: idx + 1,
    }));

    const combinedList = [...mappedDbCategories, ...defaultList];

    // Deduplicate by normalized name AND id permanently
    const uniqueMap = new Map<string, any>();
    for (const item of combinedList) {
      const nameKey = (item.name || "").trim().toLowerCase();
      const idKey = (item.id || "").trim().toLowerCase();
      const primaryKey = nameKey || idKey;

      if (!primaryKey) continue;

      if (!uniqueMap.has(primaryKey)) {
        uniqueMap.set(primaryKey, { ...item });
      } else {
        const existing = uniqueMap.get(primaryKey);
        // Merge attributes to keep the best data (sub_categories, image, icon)
        const mergedSub = Array.from(
          new Set([...(existing.sub_categories || []), ...(item.sub_categories || [])])
        );
        uniqueMap.set(primaryKey, {
          ...existing,
          ...item,
          icon: existing.icon || item.icon || '📱',
          image_url: existing.image_url || item.image_url || existing.image || item.image,
          sub_categories: mergedSub.length > 0 ? mergedSub : existing.sub_categories || [],
        });
      }
    }

    return Array.from(uniqueMap.values());
  },

  async getById(id: string) {
    try {
      const { data } = await supabase.from('categories').select('*').eq('id', id).single();
      if (data) return data;
    } catch { /* ignore */ }
    const def = defaultCategories.find((c) => c.id === id);
    return def ? { ...def, sub_categories: [], is_active: true } : null;
  },

  async create(category: any, adminName: string = 'Admin') {
    const slug = category.id || category.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const item = {
      id: slug,
      name: category.name,
      icon: category.icon || '📱',
      image_url: category.image_url || '',
      sub_categories: Array.isArray(category.sub_categories) ? category.sub_categories : [],
      is_active: category.is_active !== undefined ? Boolean(category.is_active) : true,
      display_order: Number(category.display_order) || 0,
      updated_at: new Date().toISOString(),
    };

    let result = item;
    try {
      const { data, error } = await supabase.from('categories').upsert([item], { onConflict: 'id' }).select().single();
      if (!error && data) {
        result = data;
      }
    } catch (err) {
      console.warn('CategoriesDB.create Supabase fallback:', err);
    }

    try {
      await logActivity({
        admin_name: adminName,
        action: 'create_category',
        entity_type: 'category',
        entity_id: slug,
        details: { name: item.name }
      });
    } catch { /* ignore */ }

    return result;
  },

  async update(id: string, updates: any, adminName: string = 'Admin') {
    const existing = await this.getById(id);
    const itemToUpsert = {
      id,
      name: updates.name !== undefined ? updates.name : (existing?.name || ''),
      icon: updates.icon !== undefined ? updates.icon : (existing?.icon || '📱'),
      image_url: updates.image_url !== undefined ? updates.image_url : (existing?.image_url || ''),
      sub_categories: updates.sub_categories !== undefined ? (Array.isArray(updates.sub_categories) ? updates.sub_categories : []) : (existing?.sub_categories || []),
      is_active: updates.is_active !== undefined ? Boolean(updates.is_active) : (existing?.is_active !== undefined ? existing.is_active : true),
      display_order: updates.display_order !== undefined ? Number(updates.display_order) : (existing?.display_order || 0),
      updated_at: new Date().toISOString(),
    };

    let result = itemToUpsert;
    try {
      const { data, error } = await supabase
        .from('categories')
        .upsert([itemToUpsert], { onConflict: 'id' })
        .select()
        .single();

      if (!error && data) {
        result = data;
      }
    } catch (err) {
      console.warn('CategoriesDB.update Supabase fallback:', err);
    }

    try {
      await logActivity({
        admin_name: adminName,
        action: 'update_category',
        entity_type: 'category',
        entity_id: id,
        details: updates
      });
    } catch { /* ignore log error */ }

    return result;
  },

  async delete(id: string, adminName: string = 'Admin') {
    try {
      await supabase.from('categories').delete().eq('id', id);
    } catch (err) {
      console.warn('CategoriesDB.delete Supabase error:', err);
    }

    try {
      await logActivity({
        admin_name: adminName,
        action: 'delete_category',
        entity_type: 'category',
        entity_id: id
      });
    } catch { /* ignore */ }

    return true;
  }
};

// Shipping dimensions helper (persisted in product description tag so no SQL migration is needed)
function extractShippingMeta(description?: string | null) {
  const raw = String(description || '');
  const match = raw.match(/\[SHIPPING:(\{.*?\})\]/);
  const cleanDescription = raw.replace(/\s*\[SHIPPING:\{.*?\}\]/g, '').trim();
  let meta = { weight: 0.5, length: 18, breadth: 12, height: 6 };
  if (match && match[1]) {
    try {
      const parsed = JSON.parse(match[1]);
      meta = {
        weight: Number(parsed.weight) > 0 ? Number(parsed.weight) : 0.5,
        length: Number(parsed.length) > 0 ? Number(parsed.length) : 18,
        breadth: Number(parsed.breadth) > 0 ? Number(parsed.breadth) : 12,
        height: Number(parsed.height) > 0 ? Number(parsed.height) : 6,
      };
    } catch {}
  }
  return { cleanDescription, ...meta };
}

function embedShippingMeta(description: string | undefined, product: any): string {
  const cleaned = String(description || '').replace(/\s*\[SHIPPING:\{.*?\}\]/g, '').trim();
  const weight = Number(product.weight) > 0 ? Number(product.weight) : 0.5;
  const length = Number(product.length) > 0 ? Number(product.length) : 18;
  const breadth = Number(product.breadth) > 0 ? Number(product.breadth) : 12;
  const height = Number(product.height) > 0 ? Number(product.height) : 6;
  const tag = `[SHIPPING:${JSON.stringify({ weight, length, breadth, height })}]`;
  return cleaned ? `${cleaned}\n${tag}` : tag;
}

function normalizeProductShipping(p: any) {
  const { cleanDescription, weight, length, breadth, height } = extractShippingMeta(p.description);
  return {
    ...p,
    description: cleanDescription,
    weight: p.weight !== undefined && Number(p.weight) > 0 ? Number(p.weight) : weight,
    length: p.length !== undefined && Number(p.length) > 0 ? Number(p.length) : length,
    breadth: p.breadth !== undefined && Number(p.breadth) > 0 ? Number(p.breadth) : breadth,
    height: p.height !== undefined && Number(p.height) > 0 ? Number(p.height) : height,
  };
}

// ==============================================================================
// 3. PRODUCTS REPOSITORY
// ==============================================================================
export const ProductsDB = {
  async getAll(filter?: { category?: string; sub_category?: string; search?: string; is_popular?: boolean; is_featured?: boolean; limit?: number }) {
    let dbProducts: any[] = [];
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data) {
        dbProducts = data;
      }
    } catch (err) {
      console.error('ProductsDB.getAll DB Error:', err);
    }

    // Merge: Live DB products take priority, and all default catalog products are preserved
    const dbProductIds = new Set(dbProducts.map((p) => String(p.id)));
    const merged = [
      ...dbProducts.map(p => {
        const catName = p.category_name || p.category || (p.category_id ? p.category_id.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) : 'General');
        return normalizeProductShipping({
          ...p,
          category_name: catName,
          category: p.category || catName,
          stock_quantity: p.stock_quantity !== undefined && p.stock_quantity !== null && !isNaN(Number(p.stock_quantity)) ? Number(p.stock_quantity) : 25
        });
      }),
      ...defaultProducts.filter((dp) => !dbProductIds.has(String(dp.id))).map(dp => {
        const catName = (dp as any).category_name || dp.category || (dp.category_id ? dp.category_id.replace(/-/g, ' ').replace(/\b\w/g, (l: string) => l.toUpperCase()) : 'General');
        return normalizeProductShipping({
          ...dp,
          category_name: catName,
          category: dp.category || catName,
          stock_quantity: (dp as any).stock_quantity !== undefined && (dp as any).stock_quantity !== null && !isNaN(Number((dp as any).stock_quantity)) ? Number((dp as any).stock_quantity) : 25
        });
      }),
    ];

    let list = merged;
    if (filter?.category && filter.category !== 'all') {
      const catLower = filter.category.toLowerCase();
      list = list.filter((p) =>
        (p.category_id && p.category_id.toLowerCase() === catLower) ||
        (p.category_name && p.category_name.toLowerCase() === catLower) ||
        (p.category && p.category.toLowerCase() === catLower)
      );
    }
    if (filter?.sub_category && filter.sub_category !== 'all') {
      const subLower = filter.sub_category.toLowerCase();
      list = list.filter((p) =>
        p.sub_category && p.sub_category.toLowerCase() === subLower
      );
    }
    if (filter?.search) {
      list = list.filter((p) => matchProductSearch(p, filter.search!));
    }
    if (filter?.is_popular) {
      list = list.filter((p) => p.is_popular);
    }
    if (filter?.is_featured) {
      list = list.filter((p) => p.is_featured);
    }

    return filter?.limit ? list.slice(0, filter.limit) : list;
  },

  async getById(id: string) {
    if (!id) return null;
    const cleanId = decodeURIComponent(String(id)).toLowerCase().trim();

    try {
      const { data, error } = await supabase.from('products').select('*').eq('id', id).maybeSingle();
      if (!error && data) {
        return normalizeProductShipping({
          ...data,
          stock_quantity: data.stock_quantity !== undefined && data.stock_quantity !== null && !isNaN(Number(data.stock_quantity)) ? Number(data.stock_quantity) : 25
        });
      }
    } catch (err) {
      console.error('ProductsDB.getById Supabase Error:', err);
    }

    // Check all merged products (DB + default catalog)
    try {
      const all = await this.getAll();
      const found = all.find((p) => {
        const pId = String(p.id).toLowerCase().trim();
        if (pId === cleanId) return true;
        const slug = (p.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        if (slug === cleanId) return true;
        if (cleanId.includes(pId) || pId.includes(cleanId)) return true;
        return false;
      });
      if (found) {
        return found;
      }
    } catch (err) {
      console.error('ProductsDB.getById fallback Error:', err);
    }

    const def = defaultProducts.find((p) => {
      const pId = String(p.id).toLowerCase().trim();
      if (pId === cleanId) return true;
      const slug = (p.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      return slug === cleanId || cleanId.includes(pId) || pId.includes(cleanId);
    });

    if (def) {
      return {
        ...def,
        stock_quantity: (def as any).stock_quantity !== undefined && (def as any).stock_quantity !== null && !isNaN(Number((def as any).stock_quantity)) ? Number((def as any).stock_quantity) : 25
      };
    }
    return null;
  },

  async create(product: any, adminName: string = 'Admin') {
    const id = product.id || `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const record: any = {
      id,
      name: product.name || '',
      category_id: product.category_id || 'mobiles',
      category_name: product.category_name || product.category || '',
      sub_category: product.sub_category || '',
      price: Number(product.price) || 0,
      original_price: Number(product.original_price) || Number(product.price) || 0,
      stock_quantity: Number(product.stock_quantity) || 10,
      sku: product.sku || `SKU-${id.toUpperCase()}`,
      image_url: product.image_url || (Array.isArray(product.images) && product.images.length > 0 ? product.images[0] : ''),
      images: Array.isArray(product.images) && product.images.length > 0 ? product.images.filter(Boolean) : (product.image_url ? [product.image_url] : []),
      description: embedShippingMeta(product.description, product),
      unit: product.unit || '',
      is_available: product.is_available !== undefined ? Boolean(product.is_available) : true,
      is_featured: Boolean(product.is_featured),
      is_popular: Boolean(product.is_popular),
      rating: Number(product.rating) || 4.8,
      reviews_count: Number(product.reviews_count) || 0,
      variants: Array.isArray(product.variants) ? product.variants : [],
      updated_at: new Date().toISOString(),
    };

    let result = record;
    try {
      if (record.category_id) {
        try {
          await supabase.from('categories').upsert([
            {
              id: record.category_id,
              name: record.category_name || record.category_id,
              is_active: true
            }
          ], { onConflict: 'id' });
        } catch { /* ignore category ensure */ }
      }

      const { data, error } = await supabase.from('products').upsert([record], { onConflict: 'id' }).select().single();
      if (!error && data) {
        result = normalizeProductShipping(data);
      } else if (error) {
        console.error('ProductsDB.create Supabase error:', error);
      }
    } catch (err) {
      console.warn('ProductsDB.create Supabase fallback:', err);
    }

    result = normalizeProductShipping(result);

    // Sync in memory cache
    const existingIdx = defaultProducts.findIndex((p) => String(p.id) === String(id));
    if (existingIdx !== -1) {
      defaultProducts[existingIdx] = result;
    } else {
      defaultProducts.unshift(result);
    }

    // Log Inventory initial creation
    try {
      await supabase.from('inventory_logs').insert([{
        product_id: id,
        product_name: record.name,
        change_type: 'initial_stock',
        previous_stock: 0,
        change_amount: record.stock_quantity,
        new_stock: record.stock_quantity,
        reason: 'Product creation',
        admin_name: adminName
      }]);
    } catch { /* ignore log error */ }

    try {
      await logActivity({
        admin_name: adminName,
        action: 'create_product',
        entity_type: 'product',
        entity_id: id,
        details: { name: record.name, price: record.price, stock: record.stock_quantity }
      });
    } catch { /* ignore */ }

    return result;
  },

  async update(id: string, updates: any, adminName: string = 'Admin') {
    // If stock changed, create inventory log
    if (updates.stock_quantity !== undefined) {
      const prev = await this.getById(id);
      if (prev && prev.stock_quantity !== updates.stock_quantity) {
        try {
          await supabase.from('inventory_logs').insert([{
            product_id: id,
            product_name: updates.name || prev.name,
            change_type: 'manual_adjustment',
            previous_stock: prev.stock_quantity || 0,
            change_amount: Number(updates.stock_quantity) - (prev.stock_quantity || 0),
            new_stock: Number(updates.stock_quantity),
            reason: updates.stock_reason || 'Manual Admin Update',
            admin_name: adminName
          }]);
        } catch { /* ignore log error */ }
      }
    }

    const prev = await this.getById(id);
    const recordToUpsert: any = {
      id,
      name: updates.name !== undefined ? updates.name : (prev?.name || ''),
      category_id: updates.category_id !== undefined ? updates.category_id : (prev?.category_id || 'mobiles'),
      category_name: updates.category_name !== undefined ? updates.category_name : (prev?.category_name || prev?.category || ''),
      sub_category: updates.sub_category !== undefined ? updates.sub_category : (prev?.sub_category || ''),
      price: updates.price !== undefined ? Number(updates.price) : Number(prev?.price || 0),
      original_price: updates.original_price !== undefined ? Number(updates.original_price) : Number(prev?.original_price || prev?.price || 0),
      stock_quantity: updates.stock_quantity !== undefined ? Number(updates.stock_quantity) : Number(prev?.stock_quantity || 10),
      sku: updates.sku !== undefined ? updates.sku : (prev?.sku || `SKU-${id.toUpperCase()}`),
      image_url: updates.image_url !== undefined ? updates.image_url : (prev?.image_url || (Array.isArray(updates.images) && updates.images.length > 0 ? updates.images[0] : '')),
      images: updates.images !== undefined ? (Array.isArray(updates.images) ? updates.images.filter(Boolean) : [updates.image_url].filter(Boolean)) : (prev?.images || []),
      description: embedShippingMeta(
        updates.description !== undefined ? updates.description : (prev?.description || ''),
        {
          weight: updates.weight !== undefined ? updates.weight : prev?.weight,
          length: updates.length !== undefined ? updates.length : prev?.length,
          breadth: updates.breadth !== undefined ? updates.breadth : prev?.breadth,
          height: updates.height !== undefined ? updates.height : prev?.height,
        }
      ),
      unit: updates.unit !== undefined ? updates.unit : (prev?.unit || ''),
      is_available: updates.is_available !== undefined ? Boolean(updates.is_available) : (prev?.is_available !== undefined ? prev.is_available : true),
      is_featured: updates.is_featured !== undefined ? Boolean(updates.is_featured) : Boolean(prev?.is_featured),
      is_popular: updates.is_popular !== undefined ? Boolean(updates.is_popular) : Boolean(prev?.is_popular),
      rating: updates.rating !== undefined ? Number(updates.rating) : Number(prev?.rating || 4.8),
      reviews_count: updates.reviews_count !== undefined ? Number(updates.reviews_count) : Number(prev?.reviews_count || 0),
      variants: updates.variants !== undefined ? (Array.isArray(updates.variants) ? updates.variants : []) : (prev?.variants || []),
      updated_at: new Date().toISOString(),
    };

    let result = recordToUpsert;
    try {
      if (recordToUpsert.category_id) {
        try {
          await supabase.from('categories').upsert([
            {
              id: recordToUpsert.category_id,
              name: recordToUpsert.category_name || recordToUpsert.category_id,
              is_active: true
            }
          ], { onConflict: 'id' });
        } catch { /* ignore category ensure */ }
      }

      const { data, error } = await supabase
        .from('products')
        .upsert([recordToUpsert], { onConflict: 'id' })
        .select()
        .single();

      if (!error && data) {
        result = normalizeProductShipping(data);
      } else if (error) {
        console.error('ProductsDB.update Supabase error:', error);
      }
    } catch (err) {
      console.warn('ProductsDB.update Supabase fallback:', err);
    }

    result = normalizeProductShipping(result);

    // Always update in-memory catalog cache so changes are immediately visible
    const cleanId = String(id).toLowerCase().trim();
    const defIdx = defaultProducts.findIndex((p) => {
      const pId = String(p.id).toLowerCase().trim();
      if (pId === cleanId) return true;
      const slug = (p.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      return slug === cleanId || cleanId.includes(pId) || pId.includes(cleanId);
    });
    if (defIdx !== -1) {
      defaultProducts[defIdx] = { ...defaultProducts[defIdx], ...recordToUpsert };
    } else {
      defaultProducts.unshift(recordToUpsert);
    }

    try {
      await logActivity({
        admin_name: adminName,
        action: 'update_product',
        entity_type: 'product',
        entity_id: id,
        details: recordToUpsert
      });
    } catch { /* ignore */ }

    return result;
  },

  async delete(id: string, adminName: string = 'Admin') {
    try {
      await supabase.from('products').delete().eq('id', id);
    } catch (err) {
      console.warn('ProductsDB.delete Supabase fallback:', err);
    }

    const defIdx = defaultProducts.findIndex((p) => String(p.id).toLowerCase() === String(id).toLowerCase());
    if (defIdx !== -1) {
      defaultProducts.splice(defIdx, 1);
    }

    await logActivity({
      admin_name: adminName,
      action: 'delete_product',
      entity_type: 'product',
      entity_id: id
    });

    return true;
  },

  async adjustStock(
    productId: string, 
    quantityChange: number, 
    reason: string, 
    adminName: string = 'System', 
    variantId?: string
  ) {
    const current = await this.getById(productId);
    if (!current) return null;

    let variants = Array.isArray(current.variants) ? [...current.variants] : [];
    let variantName = "";
    let previousVariantStock = 0;
    let newVariantStock = 0;

    if (variantId && variants.length > 0) {
      variants = variants.map(v => {
        if (v.id === variantId || (v.sku && v.sku === variantId)) {
          previousVariantStock = Number(v.stock_quantity) || 0;
          newVariantStock = Math.max(0, previousVariantStock + quantityChange);
          variantName = `${v.storage_label || (v.ram && v.rom ? `${v.ram} + ${v.rom}` : "")} - ${v.color || ""}`.trim();
          return {
            ...v,
            stock_quantity: newVariantStock
          };
        }
        return v;
      });
    }

    const currentStock = current.stock_quantity !== undefined && current.stock_quantity !== null && !isNaN(Number(current.stock_quantity))
      ? Number(current.stock_quantity)
      : (current.is_available !== false ? 25 : 0);
    
    // If product has variants, total stock is sum of active variants
    const newStock = variants.length > 0 
      ? variants.reduce((sum, v) => sum + (Number(v.stock_quantity) || 0), 0)
      : Math.max(0, currentStock + quantityChange);
    
    const isAvailable = newStock > 0;

    const cleanRecord: any = {
      id: current.id,
      name: current.name || '',
      category_id: current.category_id || 'mobiles',
      category_name: current.category_name || current.category || '',
      sub_category: current.sub_category || '',
      price: Number(current.price) || 0,
      original_price: Number(current.original_price) || Number(current.price) || 0,
      stock_quantity: newStock,
      sku: current.sku || `SKU-${String(current.id).toUpperCase()}`,
      image_url: current.image_url || '',
      images: Array.isArray(current.images) && current.images.length > 0 ? current.images : [current.image_url || ''],
      description: current.description || '',
      unit: current.unit || '',
      is_available: isAvailable,
      is_featured: Boolean(current.is_featured),
      is_popular: Boolean(current.is_popular),
      rating: Number(current.rating) || 4.8,
      reviews_count: Number(current.reviews_count) || 0,
      variants: variants,
      updated_at: new Date().toISOString()
    };

    const { error: upsertError } = await supabase.from('products').upsert([cleanRecord]);
    if (upsertError) {
      console.error('adjustStock Supabase upsert error:', upsertError);
    }

    try {
      await supabase.from('inventory_logs').insert([{
        product_id: current.id,
        product_name: variantName ? `${current.name} (${variantName})` : current.name,
        change_type: quantityChange < 0 ? 'order_deduct' : 'restock',
        previous_stock: variantId ? previousVariantStock : currentStock,
        change_amount: quantityChange,
        new_stock: variantId ? newVariantStock : newStock,
        reason: reason,
        admin_name: adminName
      }]);
    } catch { /* ignore log error */ }

    return { totalStock: newStock, variantStock: newVariantStock, variants };
  },

  async getVariants(productId: string) {
    const product = await this.getById(productId);
    return product ? (Array.isArray(product.variants) ? product.variants : []) : [];
  },

  async addVariant(productId: string, variantData: any, adminName: string = 'Admin') {
    const product = await this.getById(productId);
    if (!product) throw new Error('Product not found');

    const variants = Array.isArray(product.variants) ? [...product.variants] : [];
    const ram = variantData.ram || '';
    const rom = variantData.rom || '';
    const storageLabel = variantData.storage_label || (ram && rom ? `${ram} RAM + ${rom} ROM` : (rom ? `${rom} ROM` : 'Standard'));
    
    const newVariant = {
      id: variantData.id || `var_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      ram,
      rom,
      storage_label: storageLabel,
      color: variantData.color || 'Standard',
      color_code: variantData.color_code || '#334155',
      price: Number(variantData.price) || Number(product.price) || 0,
      original_price: Number(variantData.original_price) || Number(product.original_price) || Number(variantData.price) || 0,
      stock_quantity: Number(variantData.stock_quantity) || 0,
      sku: variantData.sku || `${product.sku || product.id}-${(variantData.color || 'STD').toUpperCase().slice(0, 3)}`,
      image_url: variantData.image_url || product.image_url || '',
      is_active: variantData.is_active !== undefined ? Boolean(variantData.is_active) : true,
    };

    variants.push(newVariant);
    const totalStock = variants.reduce((acc, v) => acc + (Number(v.stock_quantity) || 0), 0);

    await this.update(productId, {
      variants,
      stock_quantity: totalStock,
      is_available: totalStock > 0
    }, adminName);

    await logActivity({
      admin_name: adminName,
      action: 'add_variant',
      entity_type: 'product_variant',
      entity_id: newVariant.id,
      details: { product_name: product.name, variant: newVariant }
    });

    return newVariant;
  },

  async updateVariant(productId: string, variantId: string, updates: any, adminName: string = 'Admin') {
    const product = await this.getById(productId);
    if (!product) throw new Error('Product not found');

    let variants = Array.isArray(product.variants) ? [...product.variants] : [];
    let updatedVariant: any = null;

    variants = variants.map(v => {
      if (v.id === variantId) {
        const prevStock = v.stock_quantity;
        const newStock = updates.stock_quantity !== undefined ? Number(updates.stock_quantity) : v.stock_quantity;
        
        updatedVariant = {
          ...v,
          ...updates,
          price: updates.price !== undefined ? Number(updates.price) : v.price,
          original_price: updates.original_price !== undefined ? Number(updates.original_price) : v.original_price,
          stock_quantity: newStock,
          is_active: updates.is_active !== undefined ? Boolean(updates.is_active) : v.is_active,
        };

        if (prevStock !== newStock) {
          logActivity({
            admin_name: adminName,
            action: 'variant_stock_update',
            entity_type: 'product_variant',
            entity_id: variantId,
            details: { product_name: product.name, variant: updatedVariant.storage_label, previous: prevStock, new: newStock }
          }).catch(() => {});
        }

        return updatedVariant;
      }
      return v;
    });

    const totalStock = variants.reduce((acc, v) => acc + (Number(v.stock_quantity) || 0), 0);

    await this.update(productId, {
      variants,
      stock_quantity: totalStock,
      is_available: totalStock > 0
    }, adminName);

    return updatedVariant;
  },

  async deleteVariant(productId: string, variantId: string, adminName: string = 'Admin') {
    const product = await this.getById(productId);
    if (!product) throw new Error('Product not found');

    const variants = (Array.isArray(product.variants) ? product.variants : []).filter((v: any) => v.id !== variantId);
    const totalStock = variants.reduce((acc: number, v: any) => acc + (Number(v.stock_quantity) || 0), 0);

    await this.update(productId, {
      variants,
      stock_quantity: totalStock,
      is_available: totalStock > 0
    }, adminName);

    await logActivity({
      admin_name: adminName,
      action: 'delete_variant',
      entity_type: 'product_variant',
      entity_id: variantId,
      details: { product_name: product.name, variant_id: variantId }
    });

    return true;
  }
};

// ==============================================================================
// 4. ORDERS REPOSITORY
// ==============================================================================
export const OrdersDB = {
  async getAll(filter?: { status?: string; search?: string }) {
    let list: any[] = [...fallbackOrders];
    try {
      let query = supabase.from('orders').select('*').order('created_at', { ascending: false });

      if (filter?.status && filter.status !== 'all') {
        query = query.eq('order_status', filter.status);
      }
      if (filter?.search) {
        query = query.or(`id.ilike.%${filter.search}%,customer_name.ilike.%${filter.search}%,customer_phone.ilike.%${filter.search}%`);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data)) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id, item));
        fallbackOrders.forEach(item => {
          if (!map.has(item.id)) map.set(item.id, item);
        });
        list = Array.from(map.values());
      }
    } catch {
      // Use fallbackOrders
    }

    if (filter?.status && filter.status !== 'all') {
      list = list.filter(o => (o.order_status || '').toLowerCase() === filter.status?.toLowerCase());
    }
    if (filter?.search) {
      const s = filter.search.toLowerCase();
      list = list.filter(o =>
        (o.id && o.id.toLowerCase().includes(s)) ||
        (o.customer_name && o.customer_name.toLowerCase().includes(s)) ||
        (o.customer_phone && o.customer_phone.toLowerCase().includes(s))
      );
    }
    const EXCLUDED_EMAILS = ['priya.patel@example.com', 'vikram.singh@example.com', 'ananya.reddy@example.com', 'arjun.mehta@example.com'];
    list = list.filter(o => o.id !== 'ORD-98214-721' && !EXCLUDED_EMAILS.includes(o.customer_email));
    return list.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  },

  async delete(id: string) {
    const idx = fallbackOrders.findIndex(o => o.id === id);
    if (idx >= 0) {
      fallbackOrders.splice(idx, 1);
    }
    try {
      await supabase.from('orders').delete().eq('id', id);
    } catch (e) {
      console.warn("Supabase order delete error:", e);
    }
    return true;
  },

  async getById(id: string) {
    try {
      const { data, error } = await supabase.from('orders').select('*').eq('id', id).single();
      if (!error && data) return data;
    } catch {
      // Fallback
    }
    return fallbackOrders.find(o => o.id === id) || null;
  },

  async create(orderData: any) {
    const orderId = orderData.id || `ORD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    const items = orderData.items || [];

    const record = {
      id: orderId,
      customer_id: orderData.customer_id || null,
      customer_name: orderData.customer_name || 'Customer',
      customer_email: orderData.customer_email || '',
      customer_phone: orderData.customer_phone || '',
      shipping_address: orderData.shipping_address || '',
      items: items,
      subtotal: Number(orderData.subtotal) || Number(orderData.total_amount) || 0,
      discount_amount: Number(orderData.discount_amount) || 0,
      delivery_fee: Number(orderData.delivery_fee) || 0,
      tax_amount: Number(orderData.tax_amount) || 0,
      total_amount: Number(orderData.total_amount) || 0,
      payment_method: orderData.payment_method || 'cod',
      payment_status: orderData.payment_status || (orderData.payment_method === 'cod' ? 'pending' : 'paid'),
      order_status: orderData.order_status || 'pending',
      notes: orderData.notes || '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let createdRecord = record;
    try {
      const { data, error } = await supabase.from('orders').insert([record]).select().single();
      if (!error && data) {
        createdRecord = data;
      }
    } catch (e) {
      console.warn("Supabase order insert warning (falling back to memory):", e);
    }

    fallbackOrders.unshift(createdRecord);

    // 1. Automatically decrease stock for each ordered item
    try {
      for (const item of items) {
        if (item.id || item.product_id) {
          const pId = item.id || item.product_id;
          const qty = Number(item.quantity) || 1;
          const variantId = item.variant_id || (item as any).variantId || undefined;
          await ProductsDB.adjustStock(pId, -qty, `Order placed #${orderId}`, 'Order System', variantId);
        }
      }
    } catch (e) {
      console.warn("Stock auto-adjust warning:", e);
    }

    // 2. Automatically record customer or update total orders & spent
    try {
      if (orderData.customer_phone || orderData.customer_email) {
        await CustomersDB.upsertFromOrder(orderData);
      }
    } catch (e) {
      console.warn("Customer upsert warning:", e);
    }

    // 3. Record payment entry
    try {
      await PaymentsDB.create({
        order_id: orderId,
        customer_name: record.customer_name,
        amount: record.total_amount,
        payment_method: record.payment_method,
        payment_status: record.payment_status,
        transaction_id: orderData.transaction_id || `TXN-${Date.now()}`
      });
    } catch (e) {
      console.warn("Payment log warning:", e);
    }

    try {
      await logActivity({
        admin_name: 'Customer Web Checkout',
        action: 'create_order',
        entity_type: 'order',
        entity_id: orderId,
        details: { total: record.total_amount, customer: record.customer_name }
      });
    } catch (e) {
      console.warn("Activity log warning:", e);
    }

    return createdRecord;
  },

  async updateStatus(orderId: string, orderStatus: string, paymentStatus?: string, adminName: string = 'Admin') {
    const existing = await this.getById(orderId);
    if (!existing) throw new Error('Order not found');

    const updatePayload: any = {
      order_status: orderStatus,
      updated_at: new Date().toISOString(),
    };
    if (paymentStatus) {
      updatePayload.payment_status = paymentStatus;
    }

    let updated = { ...existing, ...updatePayload };
    try {
      const { data, error } = await supabase
        .from('orders')
        .update(updatePayload)
        .eq('id', orderId)
        .select()
        .single();
      if (!error && data) {
        updated = data;
      }
    } catch (e) {
      console.warn("Supabase updateStatus warning:", e);
    }

    const idx = fallbackOrders.findIndex(o => o.id === orderId);
    if (idx >= 0) {
      fallbackOrders[idx] = updated;
    } else {
      fallbackOrders.unshift(updated);
    }

    // If order was newly CANCELLED, restore product stock!
    if (orderStatus.toLowerCase() === 'cancelled' && (existing.order_status || '').toLowerCase() !== 'cancelled') {
      const items = Array.isArray(existing.items) ? existing.items : [];
      for (const item of items) {
        const pId = item.id || item.product_id;
        const qty = Number(item.quantity) || 1;
        const variantId = item.variant_id || (item as any).variantId || undefined;
        if (pId) {
          await ProductsDB.adjustStock(pId, qty, `Restored from Cancelled Order #${orderId}`, adminName, variantId);
        }
      }
    }

    await logActivity({
      admin_name: adminName,
      action: 'update_order_status',
      entity_type: 'order',
      entity_id: orderId,
      details: { old_status: existing.order_status, new_status: orderStatus, payment_status: paymentStatus }
    });

    return updated;
  }
};

// ==============================================================================
// 5. CUSTOMERS REPOSITORY
// ==============================================================================
export const CustomersDB = {
  async getAll() {
    let list: any[] = [...fallbackCustomers];
    try {
      const { data, error } = await supabase.from('customers').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data) && data.length > 0) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id || item.phone || item.email, item));
        fallbackCustomers.forEach(item => {
          const key = item.id || item.phone || item.email;
          if (!map.has(key)) map.set(key, item);
        });
        list = Array.from(map.values());
      }
    } catch {
      // Fallback
    }
    const EXCLUDED = [
      'cust_priya_patel',
      'cust_vikram_singh',
      'cust_ananya_reddy',
      'cust_arjun_mehta',
      'priya.patel@example.com',
      'vikram.singh@example.com',
      'ananya.reddy@example.com',
      'arjun.mehta@example.com'
    ];
    return list.filter(c => !EXCLUDED.includes(c.id) && !EXCLUDED.includes(c.email));
  },

  async getById(id: string) {
    try {
      const { data } = await supabase.from('customers').select('*').eq('id', id).single();
      if (data) return data;
    } catch {
      // Fallback
    }
    return fallbackCustomers.find(c => c.id === id || c.email === id || c.phone === id) || null;
  },

  async upsertUser(user: { name?: string; email?: string; phone?: string; address?: string }) {
    const email = user.email || '';
    const phone = user.phone || '';
    const name = user.name || 'Customer';
    const address = user.address || '';

    if (!email && !phone) return;

    const memIdx = fallbackCustomers.findIndex(c => (phone && c.phone === phone) || (email && c.email === email));
    if (memIdx >= 0) {
      if (name) fallbackCustomers[memIdx].full_name = name;
      if (address) fallbackCustomers[memIdx].address = address;
      fallbackCustomers[memIdx].updated_at = new Date().toISOString();
    } else {
      fallbackCustomers.unshift({
        id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        email,
        phone,
        full_name: name,
        address,
        total_orders: 0,
        total_spent: 0,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }

    try {
      await supabase.from('customers').upsert([{
        email,
        phone,
        full_name: name,
        address,
        status: 'active',
        updated_at: new Date().toISOString()
      }], { onConflict: 'email' });
    } catch {
      // ignore
    }
  },

  async delete(id: string) {
    const idx = fallbackCustomers.findIndex(c => c.id === id || c.email === id || c.phone === id);
    if (idx >= 0) {
      fallbackCustomers.splice(idx, 1);
    }
    try {
      await supabase.from('customers').delete().or(`id.eq.${id},email.eq.${id},phone.eq.${id}`);
    } catch {
      // ignore
    }
    return true;
  },

  async upsertFromOrder(order: any) {
    const email = order.customer_email || `user_${order.customer_phone}@myshop.local`;
    const phone = order.customer_phone || '';
    const name = order.customer_name || 'Customer';
    const address = order.shipping_address || '';
    const amount = Number(order.total_amount || 0);

    const memIdx = fallbackCustomers.findIndex(c => (phone && c.phone === phone) || (email && c.email === email));
    if (memIdx >= 0) {
      fallbackCustomers[memIdx].total_orders = (fallbackCustomers[memIdx].total_orders || 0) + 1;
      fallbackCustomers[memIdx].total_spent = Number(fallbackCustomers[memIdx].total_spent || 0) + amount;
      if (name) fallbackCustomers[memIdx].full_name = name;
      if (address) fallbackCustomers[memIdx].address = address;
      fallbackCustomers[memIdx].updated_at = new Date().toISOString();
    } else {
      fallbackCustomers.unshift({
        id: `cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        email,
        phone,
        full_name: name,
        address,
        total_orders: 1,
        total_spent: amount,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    }

    try {
      const { data: existing } = await supabase
        .from('customers')
        .select('*')
        .or(`email.eq.${email},phone.eq.${phone}`)
        .limit(1)
        .single();

      if (existing) {
        await supabase.from('customers').update({
          total_orders: (existing.total_orders || 0) + 1,
          total_spent: Number(existing.total_spent || 0) + amount,
          full_name: name || existing.full_name,
          address: address || existing.address,
          updated_at: new Date().toISOString()
        }).eq('id', existing.id);
      } else {
        await supabase.from('customers').insert([{
          email,
          phone,
          full_name: name,
          address: address,
          total_orders: 1,
          total_spent: amount,
          status: 'active'
        }]);
      }
    } catch (e) {
      console.warn('Customer upsert error:', e);
    }
  }
};

// ==============================================================================
// 6. COUPONS REPOSITORY
// ==============================================================================
export const CouponsDB = {
  async getAll() {
    let list: any[] = [...fallbackCoupons];
    try {
      const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data) && data.length > 0) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id || item.code, item));
        fallbackCoupons.forEach(item => {
          const key = item.id || item.code;
          if (!map.has(key)) map.set(key, item);
        });
        list = Array.from(map.values());
      }
    } catch {
      // Use fallback
    }
    return list;
  },

  async validateCoupon(code: string, subtotal: number, items: any[] = []) {
    let coupon: any = null;
    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .eq('code', code.toUpperCase().trim())
        .eq('is_active', true)
        .single();
      if (!error && data) {
        coupon = data;
      }
    } catch {
      // Supabase query failed
    }

    if (!coupon) {
      coupon = fallbackCoupons.find(c => c.code === code.toUpperCase().trim() && c.is_active);
    }

    if (!coupon) {
      return { valid: false, message: 'Invalid or expired coupon code' };
    }

    const today = new Date().toISOString().split('T')[0];
    if (coupon.start_date && today < coupon.start_date) {
      return { valid: false, message: 'This coupon is not active yet' };
    }
    if (coupon.end_date && today > coupon.end_date) {
      return { valid: false, message: 'This coupon has expired' };
    }
    if (coupon.min_order_value && subtotal < Number(coupon.min_order_value)) {
      return { valid: false, message: `Minimum order amount of ₹${coupon.min_order_value} required` };
    }
    if (coupon.usage_limit && (coupon.used_count || 0) >= coupon.usage_limit) {
      return { valid: false, message: 'Coupon usage limit reached' };
    }

    // Check category specification
    if (coupon.applicable_category && coupon.applicable_category !== 'all' && items && items.length > 0) {
      const matchesCategory = items.some((item: any) => 
        item.category_id === coupon.applicable_category || 
        (item.category_name && item.category_name.toLowerCase() === coupon.applicable_category.toLowerCase()) ||
        (item.category && item.category.toLowerCase() === coupon.applicable_category.toLowerCase())
      );
      if (!matchesCategory) {
        return { valid: false, message: `This coupon is only valid for items in the specified category (${coupon.applicable_category})` };
      }
    }

    // Check product specification
    if (coupon.applicable_product_id && coupon.applicable_product_id !== 'all' && items && items.length > 0) {
      const matchesProduct = items.some((item: any) => 
        String(item.id) === String(coupon.applicable_product_id) || 
        String(item.product_id) === String(coupon.applicable_product_id)
      );
      if (!matchesProduct) {
        return { valid: false, message: `This coupon is only valid for ${coupon.applicable_product_name || 'the specified product'}` };
      }
    }

    let discount = 0;
    if (coupon.discount_type === 'percentage') {
      discount = (subtotal * Number(coupon.discount_value)) / 100;
      if (coupon.max_discount_amount && discount > Number(coupon.max_discount_amount)) {
        discount = Number(coupon.max_discount_amount);
      }
    } else {
      discount = Number(coupon.discount_value);
    }

    return {
      valid: true,
      discount: Math.min(discount, subtotal),
      coupon: coupon,
      message: `Applied ${coupon.code}! Saved ₹${discount.toFixed(0)}`
    };
  },

  async create(data: any, adminName: string = 'Admin') {
    const record: any = {
      id: data.id || `coup_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      code: data.code.toUpperCase().trim(),
      discount_type: data.discount_type || 'percentage',
      discount_value: Number(data.discount_value),
      min_order_value: Number(data.min_order_value) || 0,
      max_discount_amount: data.max_discount_amount ? Number(data.max_discount_amount) : null,
      start_date: data.start_date || null,
      end_date: data.end_date || null,
      usage_limit: data.usage_limit ? Number(data.usage_limit) : null,
      used_count: 0,
      is_active: data.is_active !== undefined ? data.is_active : true,
      applicable_category: data.applicable_category || 'all',
      applicable_product_id: data.applicable_product_id || 'all',
      applicable_product_name: data.applicable_product_name || '',
      created_at: new Date().toISOString(),
    };

    let result = record;
    try {
      const { data: res, error } = await supabase.from('coupons').insert([record]).select().single();
      if (!error && res) {
        result = res;
      }
    } catch (err: any) {
      if (err?.message?.includes('column') || err?.code === 'PGRST204' || err?.code === '42703') {
        try {
          const { applicable_category, applicable_product_id, applicable_product_name, ...baseRecord } = record;
          const { data: res, error: retryError } = await supabase.from('coupons').insert([baseRecord]).select().single();
          if (!retryError && res) {
            result = { ...res, applicable_category, applicable_product_id, applicable_product_name };
          }
        } catch { /* ignore */ }
      }
    }

    fallbackCoupons.unshift(result);

    await logActivity({
      admin_name: adminName,
      action: 'create_coupon',
      entity_type: 'coupon',
      entity_id: record.code,
      details: record
    });

    return result;
  },

  async update(id: string, updates: any, adminName: string = 'Admin') {
    let result = { id, ...updates };
    try {
      const { data, error } = await supabase.from('coupons').update(updates).eq('id', id).select().single();
      if (!error && data) {
        result = data;
      }
    } catch (err: any) {
      if (err?.message?.includes('column') || err?.code === 'PGRST204' || err?.code === '42703') {
        try {
          const { applicable_category, applicable_product_id, applicable_product_name, ...baseUpdates } = updates;
          const { data, error: retryError } = await supabase.from('coupons').update(baseUpdates).eq('id', id).select().single();
          if (!retryError && data) {
            result = { ...data, applicable_category, applicable_product_id, applicable_product_name };
          }
        } catch { /* ignore */ }
      }
    }

    const idx = fallbackCoupons.findIndex(c => c.id === id || c.code === id);
    if (idx >= 0) {
      fallbackCoupons[idx] = { ...fallbackCoupons[idx], ...result };
    }

    await logActivity({
      admin_name: adminName,
      action: 'update_coupon',
      entity_type: 'coupon',
      entity_id: id,
      details: updates
    });

    return result;
  },

  async delete(id: string, adminName: string = 'Admin') {
    try {
      await supabase.from('coupons').delete().eq('id', id);
    } catch {
      // Ignore
    }

    const idx = fallbackCoupons.findIndex(c => c.id === id || c.code === id);
    if (idx >= 0) {
      fallbackCoupons.splice(idx, 1);
    }

    await logActivity({
      admin_name: adminName,
      action: 'delete_coupon',
      entity_type: 'coupon',
      entity_id: id
    });

    return true;
  }
};

// ==============================================================================
// 7. HERO & HOMEPAGE BANNERS REPOSITORY
// ==============================================================================
export const HeroSlidesDB = {
  async getAll() {
    let list: any[] = [...fallbackHeroSlides];
    try {
      const { data, error } = await supabase.from('hero_slides').select('*').order('display_order', { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id, item));
        fallbackHeroSlides.forEach(item => {
          if (!map.has(item.id)) map.set(item.id, item);
        });
        list = Array.from(map.values());
      }
    } catch {
      // Fallback
    }
    return list;
  },

  async create(slide: any, adminName: string = 'Admin') {
    const record = {
      id: slide.id || `slide_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...slide,
      created_at: new Date().toISOString(),
    };

    let result = record;
    try {
      const { data, error } = await supabase.from('hero_slides').insert([record]).select().single();
      if (!error && data) {
        result = data;
      }
    } catch (e) {
      console.warn('HeroSlides insert warning:', e);
    }

    fallbackHeroSlides.push(result);

    await logActivity({
      admin_name: adminName,
      action: 'create_banner',
      entity_type: 'banner',
      entity_id: result.id,
      details: { title: slide.title }
    });

    return result;
  },

  async update(id: string, updates: any, adminName: string = 'Admin') {
    let result = { id, ...updates };
    try {
      const { data, error } = await supabase.from('hero_slides').update(updates).eq('id', id).select().single();
      if (!error && data) {
        result = data;
      }
    } catch (e) {
      console.warn('HeroSlides update warning:', e);
    }

    const idx = fallbackHeroSlides.findIndex(s => s.id === id);
    if (idx >= 0) {
      fallbackHeroSlides[idx] = { ...fallbackHeroSlides[idx], ...result };
    }

    await logActivity({
      admin_name: adminName,
      action: 'update_banner',
      entity_type: 'banner',
      entity_id: id,
      details: updates
    });

    return result;
  },

  async delete(id: string, adminName: string = 'Admin') {
    try {
      await supabase.from('hero_slides').delete().eq('id', id);
    } catch {
      // Ignore
    }

    const idx = fallbackHeroSlides.findIndex(s => s.id === id);
    if (idx >= 0) {
      fallbackHeroSlides.splice(idx, 1);
    }

    await logActivity({
      admin_name: adminName,
      action: 'delete_banner',
      entity_type: 'banner',
      entity_id: id
    });

    return true;
  }
};

// ==============================================================================
// 8. PAYMENTS REPOSITORY
// ==============================================================================
export const PaymentsDB = {
  async getAll() {
    let list: any[] = [...fallbackPayments];
    try {
      const { data, error } = await supabase.from('payments').select('*').order('payment_date', { ascending: false });
      if (!error && Array.isArray(data)) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.order_id || item.id, item));
        fallbackPayments.forEach(item => {
          const key = item.order_id || item.id;
          if (!map.has(key)) map.set(key, item);
        });
        list = Array.from(map.values());
      }
    } catch {
      // Fallback
    }

    // Also include payment records derived from OrdersDB so Payments stays in sync with Orders
    try {
      const orders = await OrdersDB.getAll();
      const existingOrderIds = new Set(list.map(p => p.order_id).filter(Boolean));
      for (const o of orders) {
        if (o?.id && !existingOrderIds.has(o.id)) {
          list.push({
            id: `ord_pay_${o.id}`,
            order_id: o.id,
            customer_name: o.customer_name || 'Customer',
            amount: Number(o.total_amount) || 0,
            payment_method: o.payment_method || 'cod',
            payment_status: o.payment_status || 'pending',
            transaction_id: `TXN-${o.id}`,
            payment_date: o.created_at || new Date().toISOString(),
            created_at: o.created_at || new Date().toISOString(),
          });
        }
      }
    } catch {
      // ignore
    }

    return list.sort((a, b) => new Date(b.payment_date || b.created_at || 0).getTime() - new Date(a.payment_date || a.created_at || 0).getTime());
  },

  async create(payment: any) {
    const dbRecord: any = {
      order_id: payment.order_id,
      customer_name: payment.customer_name || 'Customer',
      amount: Number(payment.amount) || 0,
      payment_method: payment.payment_method || 'cod',
      payment_status: payment.payment_status || 'pending',
      transaction_id: payment.transaction_id || `TXN-${Date.now()}`,
      payment_date: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    const memoryRecord = {
      id: payment.id || `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...dbRecord,
    };

    fallbackPayments.unshift(memoryRecord);

    try {
      const { data, error } = await supabase.from('payments').insert([dbRecord]).select().single();
      if (!error && data) {
        return data;
      }
    } catch (e) {
      console.warn('Payment insert skipped/failed:', e);
    }

    return memoryRecord;
  },

  async updateStatus(id: string, status: string, adminName: string = 'Admin') {
    let result: any = { id, payment_status: status };
    if (id.startsWith('ord_pay_')) {
      const orderId = id.replace('ord_pay_', '');
      try {
        await supabase.from('orders').update({ payment_status: status, updated_at: new Date().toISOString() }).eq('id', orderId);
      } catch (e) {
        console.warn('Order payment_status sync warning:', e);
      }
    } else {
      try {
        const { data, error } = await supabase
          .from('payments')
          .update({ payment_status: status })
          .eq('id', id)
          .select()
          .single();
        if (!error && data) {
          result = data;
          if (data.order_id) {
            await supabase.from('orders').update({ payment_status: status, updated_at: new Date().toISOString() }).eq('id', data.order_id);
          }
        }
      } catch (e) {
        console.warn('Payment updateStatus warning:', e);
      }
    }

    const idx = fallbackPayments.findIndex(p => p.id === id || p.order_id === id);
    if (idx >= 0) {
      fallbackPayments[idx] = { ...fallbackPayments[idx], payment_status: status };
    }

    await logActivity({
      admin_name: adminName,
      action: 'update_payment_status',
      entity_type: 'payment',
      entity_id: id,
      details: { status }
    });

    return result;
  }
};

// ==============================================================================
// 9. ADMIN USERS & PERMISSIONS REPOSITORY
// ==============================================================================
export const AdminUsersDB = {
  async getAll() {
    try {
      const { data, error } = await supabase.from('admin_users').select('id, name, email, role, permissions, is_active, last_login, created_at').order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    } catch {
      return [{
        id: 'super-admin-id',
        name: 'Super Admin',
        email: 'admin@example.com',
        role: 'superadmin',
        permissions: ['products', 'categories', 'orders', 'customers', 'inventory', 'reports', 'coupons', 'settings', 'banners', 'gallery', 'logs', 'users'],
        is_active: true,
      }];
    }
  },

  async verifyCredentials(email: string, password: string) {
    const cleanEmail = (email || '').toLowerCase().trim();

    // 1. Check Supabase admin_users table first so reset passwords take effect immediately
    try {
      const { data: user, error } = await supabase
        .from('admin_users')
        .select('*')
        .eq('email', cleanEmail)
        .eq('is_active', true)
        .maybeSingle();

      if (!error && user) {
        if (user.password_hash !== password) {
          return null;
        }
        await supabase.from('admin_users').update({ last_login: new Date().toISOString() }).eq('id', user.id);
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          permissions: user.permissions || []
        };
      }
    } catch {
      // Fallback below if DB unavailable
    }

    // 2. Fallback default superadmin credentials if no DB record exists yet
    if (['admin@example.com', 'admin@myshop.com', 'admin', 'superadmin@example.com'].includes(cleanEmail) && password === 'admin123') {
      return {
        id: 'super-admin-id',
        name: 'Super Admin',
        email: 'admin@example.com',
        role: 'superadmin',
        permissions: ['products', 'categories', 'orders', 'customers', 'inventory', 'reports', 'coupons', 'settings', 'banners', 'gallery', 'logs', 'users']
      };
    }

    return null;
  },

  async findByEmail(email: string) {
    const cleanEmail = (email || '').toLowerCase().trim();
    try {
      const { data } = await supabase
        .from('admin_users')
        .select('id, name, email, role, is_active')
        .eq('email', cleanEmail)
        .maybeSingle();
      if (data) return data;
    } catch {}
    if (['admin@example.com', 'myshop7526@gmail.com'].includes(cleanEmail)) {
      return { id: 'super-admin-id', name: 'Super Admin', email: cleanEmail, role: 'superadmin', is_active: true };
    }
    return null;
  },

  async resetPasswordByEmail(email: string, newPassword: string) {
    const cleanEmail = (email || '').toLowerCase().trim();
    const { data: existing } = await supabase
      .from('admin_users')
      .select('id')
      .eq('email', cleanEmail)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabase
        .from('admin_users')
        .update({ password_hash: newPassword, updated_at: new Date().toISOString() })
        .eq('id', existing.id);
      if (error) throw error;
    } else {
      const { error } = await supabase
        .from('admin_users')
        .insert([{
          name: 'Super Admin',
          email: cleanEmail,
          password_hash: newPassword,
          role: 'superadmin',
          permissions: ['products', 'categories', 'orders', 'customers', 'inventory', 'reports', 'coupons', 'settings', 'banners', 'gallery', 'logs', 'users'],
          is_active: true,
        }]);
      if (error) throw error;
    }

    await logActivity({
      admin_name: cleanEmail,
      action: 'reset_admin_password',
      entity_type: 'admin_user',
      details: { email: cleanEmail }
    });

    return true;
  },

  async create(user: any, adminName: string = 'Super Admin') {
    const { data, error } = await supabase.from('admin_users').insert([{
      name: user.name,
      email: user.email.toLowerCase().trim(),
      password_hash: user.password,
      role: user.role || 'admin',
      permissions: user.permissions || ['products', 'orders', 'customers', 'inventory'],
      is_active: user.is_active !== undefined ? user.is_active : true,
    }]).select().single();

    if (error) throw error;

    await logActivity({
      admin_name: adminName,
      action: 'create_admin_user',
      entity_type: 'admin_user',
      entity_id: data.id,
      details: { email: user.email, role: user.role }
    });

    return data;
  },

  async update(id: string, updates: any, adminName: string = 'Super Admin') {
    const payload: any = { ...updates, updated_at: new Date().toISOString() };
    if (updates.password) {
      payload.password_hash = updates.password;
      delete payload.password;
    }

    const { data, error } = await supabase.from('admin_users').update(payload).eq('id', id).select().single();
    if (error) throw error;

    await logActivity({
      admin_name: adminName,
      action: 'update_admin_user',
      entity_type: 'admin_user',
      entity_id: id,
      details: { email: data.email }
    });

    return data;
  },

  async delete(id: string, adminName: string = 'Super Admin') {
    const { error } = await supabase.from('admin_users').delete().eq('id', id);
    if (error) throw error;

    await logActivity({
      admin_name: adminName,
      action: 'delete_admin_user',
      entity_type: 'admin_user',
      entity_id: id
    });

    return true;
  }
};

// ==============================================================================
// 10. SITE SETTINGS REPOSITORY
// ==============================================================================
export const SiteSettingsDB = {
  async getAll() {
    try {
      const { data, error } = await supabase.from('site_settings').select('*');
      if (error || !data || data.length === 0) {
        return {
          store_name: 'MY SHOP',
          contact_email: 'support@myshop.com',
          contact_phone: '+91 9876543210',
          whatsapp_number: '+91 9876543210',
          store_address: '123 Tech Park, Electronics City, Bengaluru, Karnataka 560100',
          delivery_fee: '49',
          free_delivery_threshold: '999',
          tax_rate: '18',
          currency_symbol: '₹',
          announcement_text: '🚀 Mega Festival Sale: Flat 20% OFF on all 5G Smartphones! Use code: FESTIVAL20',
          enable_cod: 'true',
          enable_online_payment: 'true'
        };
      }
      const map: Record<string, string> = {};
      data.forEach(item => {
        map[item.key] = item.value;
      });
      return map;
    } catch {
      return {
        store_name: 'MY SHOP',
        contact_email: 'support@myshop.com',
        contact_phone: '+91 9876543210',
        whatsapp_number: '+91 9876543210',
        store_address: '123 Tech Park, Electronics City, Bengaluru',
        delivery_fee: '49',
        free_delivery_threshold: '999',
        tax_rate: '18',
        currency_symbol: '₹',
        announcement_text: '🚀 Mega Festival Sale: Flat 20% OFF on all 5G Smartphones! Use code: FESTIVAL20',
        enable_cod: 'true',
        enable_online_payment: 'true'
      };
    }
  },

  async updateMany(settings: Record<string, string>, adminName: string = 'Admin') {
    const entries = Object.entries(settings);
    for (const [key, value] of entries) {
      await supabase.from('site_settings').upsert({
        key,
        value: String(value),
        updated_at: new Date().toISOString()
      });
    }

    await logActivity({
      admin_name: adminName,
      action: 'update_settings',
      entity_type: 'setting',
      details: settings
    });

    return true;
  }
};

// ==============================================================================
// 11. MEDIA GALLERY REPOSITORY (CLOUDINARY INTEGRATION)
// ==============================================================================
export const MediaGalleryDB = {
  async getAll() {
    let list: any[] = [...fallbackMediaGallery];
    try {
      const { data, error } = await supabase.from('media_gallery').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data) && data.length > 0) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id || item.url, item));
        fallbackMediaGallery.forEach(item => {
          const key = item.id || item.url;
          if (!map.has(key)) map.set(key, item);
        });
        list = Array.from(map.values());
      }
    } catch {
      // Fallback
    }
    return list;
  },

  async save(media: any) {
    const record = {
      id: media.id || `media_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      ...media,
      created_at: new Date().toISOString()
    };
    fallbackMediaGallery.unshift(record);

    try {
      const { data, error } = await supabase.from('media_gallery').insert([record]).select().single();
      if (!error && data) return data;
    } catch (e) {
      console.warn('Media save error:', e);
    }
    return record;
  },

  async delete(id: string) {
    try {
      await supabase.from('media_gallery').delete().eq('id', id);
    } catch { /* ignore */ }
    const idx = fallbackMediaGallery.findIndex(m => m.id === id || m.url === id);
    if (idx >= 0) fallbackMediaGallery.splice(idx, 1);
    return true;
  }
};

// ==============================================================================
// 12. ACTIVITY LOGS REPOSITORY
// ==============================================================================
export const ActivityLogsDB = {
  async getAll(limit: number = 100) {
    let list: any[] = [...fallbackActivityLogs];
    try {
      const { data, error } = await supabase
        .from('activity_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (!error && Array.isArray(data) && data.length > 0) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id, item));
        fallbackActivityLogs.forEach(item => {
          if (!map.has(item.id)) map.set(item.id, item);
        });
        list = Array.from(map.values());
      }
    } catch {
      // Fallback
    }
    return list
      .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      .slice(0, limit);
  }
};

// ==============================================================================
// 13. INVENTORY LOGS REPOSITORY
// ==============================================================================
export const InventoryLogsDB = {
  async getAll(productId?: string) {
    let list: any[] = [...fallbackInventoryLogs];
    try {
      let query = supabase
        .from('inventory_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (productId) {
        query = query.eq('product_id', productId);
      }

      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id, item));
        fallbackInventoryLogs.forEach(item => {
          if (!map.has(item.id)) map.set(item.id, item);
        });
        list = Array.from(map.values());
      }
    } catch { /* ignore */ }

    if (productId) {
      list = list.filter(l => l.product_id === productId);
    }
    return list.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()).slice(0, 100);
  },

  async logChange(
    productId: string,
    productName: string,
    changeAmount: number,
    previousStock: number,
    newStock: number,
    reason: string,
    adminName: string = 'Admin'
  ) {
    const record = {
      id: `inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      product_id: productId,
      product_name: productName,
      change_amount: changeAmount,
      previous_stock: previousStock,
      new_stock: newStock,
      reason,
      created_by: adminName,
      created_at: new Date().toISOString()
    };
    fallbackInventoryLogs.unshift(record);

    try {
      const { data, error } = await supabase
        .from('inventory_logs')
        .insert([record])
        .select()
        .single();
      if (!error && data) return data;
    } catch { /* ignore */ }
    return record;
  }
};

// ==============================================================================
// 14. SERVICE BOOKINGS REPOSITORY (Mobile Display Replacement & Installation)
// ==============================================================================
export const ServiceBookingsDB = {
  async getAll(filter?: { status?: string; search?: string }) {
    let list: any[] = [...fallbackServiceBookings];
    try {
      let query = supabase.from('service_bookings').select('*').order('created_at', { ascending: false });
      if (filter?.status && filter.status !== 'all') {
        query = query.eq('status', filter.status);
      }
      if (filter?.search) {
        query = query.or(`id.ilike.%${filter.search}%,customer_name.ilike.%${filter.search}%,customer_phone.ilike.%${filter.search}%,device_model.ilike.%${filter.search}%`);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        const map = new Map<string, any>();
        data.forEach(item => map.set(item.id, item));
        fallbackServiceBookings.forEach(item => {
          if (!map.has(item.id)) map.set(item.id, item);
        });
        list = Array.from(map.values());
      }
    } catch { /* fallback */ }

    if (filter?.status && filter.status !== 'all') {
      list = list.filter(b => (b.status || '').toLowerCase() === filter.status?.toLowerCase());
    }
    if (filter?.search) {
      const s = filter.search.toLowerCase();
      list = list.filter(b =>
        (b.id && b.id.toLowerCase().includes(s)) ||
        (b.customer_name && b.customer_name.toLowerCase().includes(s)) ||
        (b.customer_phone && b.customer_phone.toLowerCase().includes(s)) ||
        (b.device_model && b.device_model.toLowerCase().includes(s))
      );
    }
    return list.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
  },

  async getById(id: string) {
    try {
      const { data, error } = await supabase.from('service_bookings').select('*').eq('id', id).single();
      if (!error && data) return data;
    } catch { /* fallback */ }
    return fallbackServiceBookings.find(b => b.id === id) || null;
  },

  async create(bookingData: {
    customer_name: string;
    customer_phone: string;
    customer_email?: string;
    address?: string;
    city?: string;
    pincode?: string;
    device_brand: string;
    device_model: string;
    screen_type: string;
    estimated_price: number;
    preferred_date: string;
    preferred_time?: string;
    notes?: string;
  }) {
    const bookingId = `SRV-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
    const record = {
      id: bookingId,
      customer_name: bookingData.customer_name || 'Customer',
      customer_phone: bookingData.customer_phone || '',
      customer_email: bookingData.customer_email || '',
      address: bookingData.address || '',
      city: bookingData.city || 'Tech City',
      pincode: bookingData.pincode || '',
      device_brand: bookingData.device_brand || 'Smartphone',
      device_model: bookingData.device_model || 'Standard Model',
      screen_type: bookingData.screen_type || 'Original OLED Display',
      estimated_price: Number(bookingData.estimated_price) || 2499,
      preferred_date: bookingData.preferred_date || new Date().toISOString().split('T')[0],
      preferred_time: bookingData.preferred_time || '10:00 AM - 01:00 PM',
      notes: bookingData.notes || '',
      status: 'pending',
      admin_notes: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    fallbackServiceBookings.unshift(record);

    try {
      const { data, error } = await supabase.from('service_bookings').insert([record]).select().single();
      if (!error && data) {
        // success
      }
    } catch (e) {
      console.warn('ServiceBookings insert warning:', e);
    }

    await logActivity({
      admin_name: 'Customer Online',
      action: 'book_display_service',
      entity_type: 'service_booking',
      entity_id: bookingId,
      details: { model: record.device_model, price: record.estimated_price }
    });

    return record;
  },

  async updateStatus(id: string, status: string, adminNotes?: string, adminName: string = 'Admin') {
    const updates: any = {
      status,
      updated_at: new Date().toISOString(),
    };
    if (adminNotes !== undefined) updates.admin_notes = adminNotes;

    let result = { id, ...updates };

    const idx = fallbackServiceBookings.findIndex(b => b.id === id);
    if (idx >= 0) {
      fallbackServiceBookings[idx] = { ...fallbackServiceBookings[idx], ...updates };
      result = fallbackServiceBookings[idx];
    }

    try {
      const { data, error } = await supabase
        .from('service_bookings')
        .update(updates)
        .eq('id', id)
        .select()
        .single();
      if (!error && data) {
        result = data;
      }
    } catch (e) {
      console.warn('ServiceBookings update status warning:', e);
    }

    await logActivity({
      admin_name: adminName,
      action: 'update_service_status',
      entity_type: 'service_booking',
      entity_id: id,
      details: updates
    });

    return result;
  },

  async delete(id: string, adminName: string = 'Admin') {
    try {
      await supabase.from('service_bookings').delete().eq('id', id);
    } catch { /* ignore */ }

    const idx = fallbackServiceBookings.findIndex(b => b.id === id);
    if (idx >= 0) fallbackServiceBookings.splice(idx, 1);

    await logActivity({
      admin_name: adminName,
      action: 'delete_service_booking',
      entity_type: 'service_booking',
      entity_id: id
    });

    return true;
  }
};

// ==============================================================================
// 14. BRANDS REPOSITORY (Mobile & Category Brands)
// ==============================================================================
export const defaultBrands = [
  { id: "samsung", name: "Samsung Galaxy", query: "Samsung", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/2/24/Samsung_Logo.svg", is_active: true, display_order: 1 },
  { id: "apple", name: "Apple iPhone", query: "Apple", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/f/fa/Apple_logo_black.svg", is_active: true, display_order: 2 },
  { id: "oneplus", name: "OnePlus", query: "OnePlus", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/f/f8/OP_LU_RGB_red_191211.svg", is_active: true, display_order: 3 },
  { id: "google-pixel", name: "Google Pixel", query: "Pixel", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/2/2f/Google_2015_logo.svg", is_active: true, display_order: 4 },
  { id: "vivo", name: "Vivo", query: "Vivo", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/e/e5/Vivo_mobile_logo.png", is_active: true, display_order: 5 },
  { id: "motorola", name: "Motorola", query: "Motorola", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/4/47/Motorola_new_logo.svg", is_active: true, display_order: 6 },
  { id: "realme", name: "Realme", query: "realme", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/a/a2/Realme_logo.svg", is_active: true, display_order: 7 },
  { id: "xiaomi-redmi", name: "Xiaomi / Redmi", query: "Redmi", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/2/29/Xiaomi_logo.svg", is_active: true, display_order: 8 },
  { id: "nothing", name: "Nothing Phone", query: "Nothing", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/e/eb/Nothing_Technology_Limited_logo.svg", is_active: true, display_order: 9 },
  { id: "iqoo", name: "iQOO", query: "iQOO", category: "Mobiles", logo_url: "https://upload.wikimedia.org/wikipedia/commons/7/77/IQOO_logo.svg", is_active: true, display_order: 10 },
  { id: "anker", name: "Anker", query: "Anker", category: "Mobile Accessories", logo_url: "https://upload.wikimedia.org/wikipedia/commons/a/ad/Anker_logo.svg", is_active: true, display_order: 11 },
  { id: "spigen", name: "Spigen", query: "Spigen", category: "Mobile Accessories", logo_url: "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&q=80&w=200", is_active: true, display_order: 12 },
  { id: "boat", name: "boAt", query: "boAt", category: "Mobile Accessories", logo_url: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&q=80&w=200", is_active: true, display_order: 13 },
  { id: "noise", name: "Noise", query: "Noise", category: "Smart Technology", logo_url: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&q=80&w=200", is_active: true, display_order: 14 },
  { id: "nike", name: "Nike", query: "Nike", category: "Fashion", logo_url: "https://upload.wikimedia.org/wikipedia/commons/a/a6/Logo_NIKE.svg", is_active: true, display_order: 15 },
  { id: "tanishq", name: "Tanishq", query: "Tanishq", category: "Jewellery", logo_url: "https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&q=80&w=200", is_active: true, display_order: 16 },
  { id: "ather", name: "Ather Energy", query: "Ather", category: "EV Vehicles", logo_url: "https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&q=80&w=200", is_active: true, display_order: 17 },
  { id: "ola", name: "Ola Electric", query: "Ola", category: "EV Vehicles", logo_url: "https://images.unsplash.com/photo-1558981806-ec527fa84c39?auto=format&fit=crop&q=80&w=200", is_active: true, display_order: 18 },
];

export const BrandsDB = {
  async getAll(category?: string) {
    let list: any[] = [];
    try {
      const { data, error } = await supabase
        .from('brands')
        .select('*')
        .order('display_order', { ascending: true });

      if (!error && data && data.length > 0) {
        list = data;
      }
    } catch {
      // Fallback
    }

    if (list.length === 0) {
      try {
        const { data: settingsData } = await supabase
          .from('site_settings')
          .select('*')
          .eq('key', 'custom_brands')
          .single();
        if (settingsData && settingsData.value) {
          const parsed = typeof settingsData.value === 'string' ? JSON.parse(settingsData.value) : settingsData.value;
          if (Array.isArray(parsed) && parsed.length > 0) {
            list = parsed;
          }
        }
      } catch {
        // Fallback
      }
    }

    if (list.length === 0) {
      list = defaultBrands;
    }

    if (category && category.toLowerCase() !== 'all') {
      const c = category.toLowerCase().trim();
      list = list.filter((b) => {
        if (!b.category || b.category.toLowerCase() === 'all') return true;
        const bCat = b.category.toLowerCase();
        if (bCat === c) return true;
        if (c.includes('mobile') || c.includes('smart') || c.includes('phone') || c.includes('flagship')) {
          return bCat.includes('mobile') || bCat === 'mobiles';
        }
        if (c.includes('access') || c.includes('charger') || c.includes('power')) {
          return bCat.includes('access');
        }
        if (c.includes('refurb') || c.includes('old')) {
          return bCat.includes('mobile') || bCat.includes('refurb');
        }
        return bCat.includes(c) || c.includes(bCat);
      });
    }

    return list;
  },

  async getById(id: string) {
    const all = await this.getAll();
    return all.find((b) => b.id === id || b.name.toLowerCase() === id.toLowerCase()) || null;
  },

  async create(brandData: any, adminName: string = 'Admin') {
    const slug = brandData.id || brandData.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const newBrand = {
      id: slug,
      name: brandData.name,
      query: brandData.query || brandData.name,
      category: brandData.category || 'Mobiles',
      logo_url: brandData.logo_url || '',
      is_active: brandData.is_active !== false,
      display_order: Number(brandData.display_order) || 1,
      created_at: new Date().toISOString(),
    };

    try {
      await supabase.from('brands').insert([newBrand]);
    } catch {
      // Fallback
    }

    // Save to settings backup
    try {
      const existing = await this.getAll();
      const updated = [...existing.filter(b => b.id !== slug), newBrand];
      await supabase.from('site_settings').upsert({
        key: 'custom_brands',
        value: JSON.stringify(updated),
        updated_at: new Date().toISOString()
      }, { onConflict: 'key' });
    } catch {
      // Ignore
    }

    await logActivity({
      admin_name: adminName,
      action: 'create_brand',
      entity_type: 'brand',
      entity_id: slug,
      details: newBrand
    });

    return newBrand;
  },

  async update(id: string, updates: any, adminName: string = 'Admin') {
    try {
      await supabase.from('brands').update(updates).eq('id', id);
    } catch {
      // Fallback
    }

    try {
      const existing = await this.getAll();
      const updated = existing.map(b => (b.id === id ? { ...b, ...updates } : b));
      await supabase.from('site_settings').upsert({
        key: 'custom_brands',
        value: JSON.stringify(updated),
        updated_at: new Date().toISOString()
      }, { onConflict: 'key' });
    } catch {
      // Ignore
    }

    await logActivity({
      admin_name: adminName,
      action: 'update_brand',
      entity_type: 'brand',
      entity_id: id,
      details: updates
    });

    return { id, ...updates };
  },

  async delete(id: string, adminName: string = 'Admin') {
    try {
      await supabase.from('brands').delete().eq('id', id);
    } catch {
      // Fallback
    }

    try {
      const existing = await this.getAll();
      const updated = existing.filter(b => b.id !== id);
      await supabase.from('site_settings').upsert({
        key: 'custom_brands',
        value: JSON.stringify(updated),
        updated_at: new Date().toISOString()
      }, { onConflict: 'key' });
    } catch {
      // Ignore
    }

    await logActivity({
      admin_name: adminName,
      action: 'delete_brand',
      entity_type: 'brand',
      entity_id: id
    });

    return true;
  }
};

export default {
  CategoriesDB,
  ProductsDB,
  OrdersDB,
  CustomersDB,
  CouponsDB,
  HeroSlidesDB,
  PaymentsDB,
  AdminUsersDB,
  SiteSettingsDB,
  MediaGalleryDB,
  ActivityLogsDB,
  InventoryLogsDB,
  ServiceBookingsDB,
  BrandsDB,
};

