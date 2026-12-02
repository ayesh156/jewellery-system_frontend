import {
  createDemoSeedData,
  DEMO_SCHEMA_VERSION,
  DEMO_STORAGE_KEY,
  type DemoCounter,
  type DemoState,
} from './seedData';

/**
 * Custom error thrown by the client-side mock API engine so `api.ts`
 * can convert it directly into `ApiError(statusCode, message)`.
 */
export class MockApiError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'MockApiError';
    this.statusCode = statusCode;
  }
}

const DEFAULT_PREFIXES: Record<string, string> = {
  invoice: 'INV',
  clearance: 'PWN',
  product: 'PRD',
  category: 'CAT',
  customer: 'CUS',
};

/**
 * Reads the persisted demo state from `localStorage`, re-seeding automatically
 * when missing, corrupted, or on an older schema version.
 */
export function loadDemoState(): DemoState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DemoState;
      if (parsed && parsed.schemaVersion === DEMO_SCHEMA_VERSION && Array.isArray(parsed.products)) {
        return parsed;
      }
    }
  } catch {
    // Fall through to re-seed
  }
  const seeded = createDemoSeedData();
  saveDemoState(seeded);
  return seeded;
}

/**
 * Persists the current demo state into `localStorage`.
 */
export function saveDemoState(state: DemoState): void {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
}

/**
 * Resets all demo data back to the initial seed state.
 */
export function resetDemoData(): DemoState {
  const fresh = createDemoSeedData();
  saveDemoState(fresh);
  return fresh;
}

/**
 * Builds a synthetic JWT-like token for a demo user ID.
 */
export function makeDemoToken(userId: string): string {
  return `demo-token-${userId}`;
}

/**
 * Resolves the user ID from an `Authorization: Bearer ...` header or stored token.
 */
function resolveUserIdFromAuth(headers?: Record<string, string>): string {
  const authHeader = headers?.Authorization || headers?.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim() || localStorage.getItem('jewellery-auth-token') || '';
  if (token.startsWith('demo-token-')) {
    return token.slice('demo-token-'.length);
  }
  return 'USR-01';
}

function stripPassword(u: any) {
  if (!u) return null;
  const { password: _pw, ...safe } = u;
  return safe;
}

function formatCounter(c: DemoCounter) {
  const nextNum = c.lastNumber + 1;
  const padded = String(nextNum).padStart(c.paddingLength, '0');
  return {
    id: c.id,
    entityType: c.entityType,
    shopCode: c.shopCode,
    prefix: c.prefix,
    lastNumber: c.lastNumber,
    paddingLength: c.paddingLength,
    nextNumber: nextNum,
    nextFormatted: `${c.shopCode}${padded}`,
    nextFormattedId: `${c.shopCode}-${c.prefix}-${padded}`,
  };
}

function sortItems<T extends Record<string, any>>(
  items: T[],
  sortBy: string,
  sortOrder: string,
): T[] {
  const dir = sortOrder === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const va = a[sortBy];
    const vb = b[sortBy];
    if (va === vb) return 0;
    if (va === undefined || va === null) return 1;
    if (vb === undefined || vb === null) return -1;
    const na = Number(va);
    const nb = Number(vb);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && String(va).trim() !== '' && String(vb).trim() !== '') {
      return (na - nb) * dir;
    }
    return String(va).localeCompare(String(vb)) * dir;
  });
}

function paginate<T>(items: T[], pageStr?: string | null, limitStr?: string | null) {
  const page = Math.max(1, parseInt(pageStr || '1', 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(limitStr || '50', 10) || 50));
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const start = (page - 1) * limit;
  return {
    data: items.slice(start, start + limit),
    pagination: { page, limit, total, totalPages },
  };
}

function parseBody(options?: RequestInit): any {
  if (!options?.body) return {};
  if (typeof options.body === 'string') {
    try {
      return JSON.parse(options.body);
    } catch {
      return {};
    }
  }
  return options.body;
}

/**
 * Handles any API request in Demo Mode against the `localStorage`-backed dataset.
 * Never performs network I/O and returns envelopes identical to the Express/Prisma backend.
 */
export async function handleMockApiRequest<T = any>(
  endpoint: string,
  options?: RequestInit,
): Promise<T> {
  const method = (options?.method || 'GET').toUpperCase();
  const [rawPath, rawQuery = ''] = endpoint.split('?');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const qs = new URLSearchParams(rawQuery);
  const body = parseBody(options);
  const headers = (options?.headers || {}) as Record<string, string>;

  const state = loadDemoState();

  // ── Health ────────────────────────────────────────────────────────────
  if (method === 'GET' && path === '/health') {
    return {
      success: true,
      status: 'ok',
      mode: 'demo',
      timestamp: new Date().toISOString(),
    } as unknown as T;
  }

  // ── Auth ──────────────────────────────────────────────────────────────
  if (method === 'POST' && path === '/auth/login') {
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = state.users.find((u) => u.username.toLowerCase() === username);
    if (!user) {
      throw new MockApiError(401, 'Invalid username or password');
    }
    if (user.isActive === false) {
      throw new MockApiError(403, 'Account is deactivated. Contact administrator.');
    }
    if (user.password && password && user.password !== password && password !== 'demo123') {
      throw new MockApiError(401, 'Invalid username or password');
    }
    user.lastLoginAt = new Date().toISOString();
    saveDemoState(state);
    return {
      status: 'success',
      data: {
        token: makeDemoToken(user.id),
        user: stripPassword(user),
      },
    } as unknown as T;
  }

  if (method === 'GET' && path === '/auth/me') {
    const userId = resolveUserIdFromAuth(headers);
    const user = state.users.find((u) => u.id === userId) || state.users[0];
    if (!user) throw new MockApiError(404, 'User not found');
    return { status: 'success', data: stripPassword(user) } as unknown as T;
  }

  if (method === 'PUT' && path === '/auth/change-password') {
    const userId = resolveUserIdFromAuth(headers);
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new MockApiError(404, 'User not found');
    if (user.password && body.currentPassword && user.password !== body.currentPassword && body.currentPassword !== 'demo123') {
      throw new MockApiError(400, 'Current password is incorrect');
    }
    user.password = body.newPassword;
    user.updatedAt = new Date().toISOString();
    saveDemoState(state);
    return { status: 'success', data: { updated: true } } as unknown as T;
  }

  if (method === 'PUT' && path === '/auth/preferences') {
    const userId = resolveUserIdFromAuth(headers);
    const user = state.users.find((u) => u.id === userId);
    if (!user) throw new MockApiError(404, 'User not found');
    if (body.pawnBillFormat !== undefined) {
      user.pawnBillFormat = body.pawnBillFormat;
    }
    user.updatedAt = new Date().toISOString();
    saveDemoState(state);
    return { status: 'success', data: stripPassword(user) } as unknown as T;
  }

  // ── Users ─────────────────────────────────────────────────────────────
  if (path === '/users' && method === 'GET') {
    return { status: 'success', data: state.users.map(stripPassword) } as unknown as T;
  }
  if (path === '/users' && method === 'POST') {
    const username = String(body.username || '').trim().toLowerCase();
    if (!username) throw new MockApiError(400, 'Username is required');
    if (state.users.some((u) => u.username.toLowerCase() === username)) {
      throw new MockApiError(409, 'Username already exists');
    }
    if (state.users.some((u) => u.email.toLowerCase() === String(body.email || '').toLowerCase())) {
      throw new MockApiError(409, 'Email already exists');
    }
    const newUser = {
      id: `USR-${String(state.users.length + 1).padStart(2, '0')}`,
      username,
      email: body.email,
      fullName: body.fullName,
      phone: body.phone || '',
      role: body.role || 'sales',
      shopCode: body.shopCode || 'M',
      isActive: true,
      pawnBillFormat: 'A4',
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      password: body.password || 'demo123',
    };
    state.users.unshift(newUser);
    saveDemoState(state);
    return { status: 'success', data: stripPassword(newUser) } as unknown as T;
  }
  const userMatch = path.match(/^\/users\/([^/]+)$/);
  if (userMatch) {
    const id = decodeURIComponent(userMatch[1]);
    const idx = state.users.findIndex((u) => u.id === id);
    if (method === 'GET') {
      if (idx === -1) throw new MockApiError(404, 'User not found');
      return { status: 'success', data: stripPassword(state.users[idx]) } as unknown as T;
    }
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'User not found');
      const existing = state.users[idx];
      state.users[idx] = {
        ...existing,
        ...(body.email !== undefined ? { email: body.email } : {}),
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.role !== undefined ? { role: body.role } : {}),
        ...(body.shopCode !== undefined ? { shopCode: body.shopCode } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.pawnBillFormat !== undefined ? { pawnBillFormat: body.pawnBillFormat } : {}),
        ...(body.password ? { password: body.password } : {}),
        updatedAt: new Date().toISOString(),
      };
      saveDemoState(state);
      return { status: 'success', data: stripPassword(state.users[idx]) } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'User not found');
      const currentUserId = resolveUserIdFromAuth(headers);
      if (currentUserId === id) {
        throw new MockApiError(400, 'Cannot delete your own account');
      }
      const [removed] = state.users.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: stripPassword(removed) } as unknown as T;
    }
  }

  // ── Categories ────────────────────────────────────────────────────────
  if (path === '/categories' && method === 'GET') {
    const sorted = [...state.categories].sort((a, b) => a.name.localeCompare(b.name));
    return { status: 'success', data: sorted } as unknown as T;
  }
  if (path === '/categories' && method === 'POST') {
    const trimmedName = String(body.name || '').trim();
    if (!trimmedName) throw new MockApiError(400, 'Category name is required');
    const parentId = body.parentId && String(body.parentId).trim() ? String(body.parentId).trim() : null;
    if (parentId && !state.categories.some((c) => c.id === parentId)) {
      throw new MockApiError(400, `Parent category '${parentId}' does not exist`);
    }
    const created = {
      id: String(body.id || `M-CAT-${Date.now()}`).trim(),
      name: trimmedName,
      description: body.description && String(body.description).trim() ? String(body.description).trim() : '',
      parentId,
      icon: body.icon && String(body.icon).trim() ? String(body.icon).trim() : '💎',
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.categories.push(created);
    saveDemoState(state);
    return { status: 'success', data: created } as unknown as T;
  }
  const catMatch = path.match(/^\/categories\/([^/]+)$/);
  if (catMatch) {
    const id = decodeURIComponent(catMatch[1]);
    const idx = state.categories.findIndex((c) => c.id === id);
    if (method === 'GET') {
      if (idx === -1) throw new MockApiError(404, 'Category not found');
      return { status: 'success', data: state.categories[idx] } as unknown as T;
    }
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'Category not found');
      const existing = state.categories[idx];
      const nextParentId =
        body.parentId !== undefined
          ? body.parentId && String(body.parentId).trim()
            ? String(body.parentId).trim()
            : null
          : existing.parentId;
      if (nextParentId === id) {
        throw new MockApiError(400, 'A category cannot be its own parent');
      }
      const updated = {
        ...existing,
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.description !== undefined ? { description: String(body.description || '').trim() } : {}),
        parentId: nextParentId,
        ...(body.icon !== undefined ? { icon: body.icon && String(body.icon).trim() ? String(body.icon).trim() : '💎' } : {}),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
        updatedAt: new Date().toISOString(),
      };
      state.categories[idx] = updated;
      // Sync categoryName on products
      state.products.forEach((p) => {
        if (p.categoryId === id) p.categoryName = updated.name;
      });
      saveDemoState(state);
      return { status: 'success', data: updated } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'Category not found');
      const productCount = state.products.filter((p) => p.categoryId === id).length;
      if (productCount > 0) {
        throw new MockApiError(409, `Cannot delete: ${productCount} product(s) are using this category`);
      }
      const childCount = state.categories.filter((c) => c.parentId === id).length;
      if (childCount > 0) {
        throw new MockApiError(409, `Cannot delete: ${childCount} sub-category(s) depend on this category`);
      }
      const [removed] = state.categories.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: removed } as unknown as T;
    }
  }

  // ── Products ──────────────────────────────────────────────────────────
  if (path === '/products/counts' && method === 'GET') {
    const byCategory: Record<string, number> = {};
    const byKarat: Record<string, number> = {};
    for (const p of state.products) {
      if (p.categoryId) {
        byCategory[p.categoryId] = (byCategory[p.categoryId] || 0) + 1;
      }
      if (p.karat) {
        byKarat[p.karat] = (byKarat[p.karat] || 0) + 1;
      }
    }
    return { status: 'success', data: { byCategory, byKarat } } as unknown as T;
  }

  if (path === '/products' && method === 'GET') {
    let list = [...state.products];
    const search = qs.get('search')?.trim().toLowerCase();
    if (search && search.length >= 1) {
      list = list.filter(
        (p) =>
          p.name?.toLowerCase().includes(search) ||
          p.sku?.toLowerCase().includes(search) ||
          p.barcode?.toLowerCase().includes(search),
      );
    }
    const categoryId = qs.get('categoryId');
    if (categoryId) list = list.filter((p) => p.categoryId === categoryId);
    const metalType = qs.get('metalType');
    if (metalType) list = list.filter((p) => p.metalType === metalType);
    const karat = qs.get('karat');
    if (karat) list = list.filter((p) => p.karat === karat);
    const isActive = qs.get('isActive');
    if (isActive !== null && isActive !== '') {
      list = list.filter((p) => String(p.isActive) === isActive);
    }
    const sortBy = qs.get('sortBy') || 'name';
    const sortOrder = qs.get('sortOrder') || 'asc';
    list = sortItems(list, sortBy, sortOrder);
    const paged = paginate(list, qs.get('page'), qs.get('limit'));
    return { status: 'success', ...paged } as unknown as T;
  }

  if (path === '/products' && method === 'POST') {
    const cat = state.categories.find((c) => c.id === body.categoryId);
    if (!cat) throw new MockApiError(400, 'Category not found');
    const created = {
      ...body,
      id: body.id || `M-PRD-${Date.now()}`,
      categoryName: cat.name,
      makingCharges: body.makingCharges || '0.00',
      reorderLevel: body.reorderLevel ?? 0,
      gemstones: Array.isArray(body.gemstones) ? body.gemstones : [],
      dateAdded: body.dateAdded || new Date().toISOString().slice(0, 10),
      lastUpdated: new Date().toISOString(),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    };
    state.products.unshift(created);
    saveDemoState(state);
    return { status: 'success', data: created } as unknown as T;
  }

  const productStockMatch = path.match(/^\/products\/([^/]+)\/stock$/);
  if (productStockMatch && method === 'PATCH') {
    const id = decodeURIComponent(productStockMatch[1]);
    const idx = state.products.findIndex((p) => p.id === id);
    if (idx === -1) throw new MockApiError(404, 'Product not found');
    state.products[idx] = {
      ...state.products[idx],
      stockQuantity: Math.max(0, Number(body.quantity ?? 0)),
      lastUpdated: new Date().toISOString(),
    };
    saveDemoState(state);
    return { status: 'success', data: state.products[idx] } as unknown as T;
  }

  const productMatch = path.match(/^\/products\/([^/]+)$/);
  if (productMatch) {
    const id = decodeURIComponent(productMatch[1]);
    const idx = state.products.findIndex((p) => p.id === id);
    if (method === 'GET') {
      if (idx === -1) throw new MockApiError(404, 'Product not found');
      return { status: 'success', data: state.products[idx] } as unknown as T;
    }
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'Product not found');
      const cat = body.categoryId
        ? state.categories.find((c) => c.id === body.categoryId)
        : state.categories.find((c) => c.id === state.products[idx].categoryId);
      state.products[idx] = {
        ...state.products[idx],
        ...body,
        categoryName: cat?.name || state.products[idx].categoryName,
        lastUpdated: new Date().toISOString(),
      };
      saveDemoState(state);
      return { status: 'success', data: state.products[idx] } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'Product not found');
      const [removed] = state.products.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: removed } as unknown as T;
    }
  }

  // ── Customers ─────────────────────────────────────────────────────────
  if (path === '/customers' && method === 'GET') {
    let list = [...state.customers];
    const search = qs.get('search')?.trim().toLowerCase();
    if (search && search.length >= 1) {
      list = list.filter(
        (c) =>
          c.name?.toLowerCase().includes(search) ||
          c.phone?.toLowerCase().includes(search) ||
          c.email?.toLowerCase().includes(search) ||
          c.nic?.toLowerCase().includes(search) ||
          c.businessName?.toLowerCase().includes(search),
      );
    }
    const customerType = qs.get('customerType');
    if (customerType) list = list.filter((c) => c.customerType === customerType);
    const isActive = qs.get('isActive');
    if (isActive !== null && isActive !== '') {
      list = list.filter((c) => String(c.isActive) === isActive);
    }
    const sortBy = qs.get('sortBy') || 'name';
    const sortOrder = qs.get('sortOrder') || 'asc';
    list = sortItems(list, sortBy, sortOrder);
    const paged = paginate(list, qs.get('page'), qs.get('limit'));
    return { status: 'success', ...paged } as unknown as T;
  }

  if (path === '/customers' && method === 'POST') {
    const created = {
      ...body,
      id: body.id || `M-CUS-${Date.now()}`,
      registrationDate: body.registrationDate || new Date().toISOString().slice(0, 10),
      totalPurchased: body.totalPurchased || '0.00',
      customerType: body.customerType || 'retail',
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.customers.unshift(created);
    saveDemoState(state);
    return { status: 'success', data: created } as unknown as T;
  }

  const customerMatch = path.match(/^\/customers\/([^/]+)$/);
  if (customerMatch) {
    const id = decodeURIComponent(customerMatch[1]);
    const idx = state.customers.findIndex((c) => c.id === id);
    if (method === 'GET') {
      if (idx === -1) throw new MockApiError(404, 'Customer not found');
      return { status: 'success', data: state.customers[idx] } as unknown as T;
    }
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'Customer not found');
      const updated = {
        ...state.customers[idx],
        ...body,
        updatedAt: new Date().toISOString(),
      };
      state.customers[idx] = updated;
      // Cascade customer details to invoices and clearances
      state.invoices.forEach((inv) => {
        if (inv.customerId === id) {
          if (body.name !== undefined) inv.customerName = updated.name;
          if (body.phone !== undefined) inv.customerPhone = updated.phone;
          if (body.address !== undefined) {
            inv.customerAddress = updated.city ? `${updated.address}, ${updated.city}` : updated.address;
          }
        }
      });
      state.clearances.forEach((clr) => {
        if (clr.customerId === id) {
          if (body.name !== undefined) clr.customerName = updated.name;
          if (body.phone !== undefined) clr.customerPhone = updated.phone;
          if (body.nic !== undefined) clr.customerNic = updated.nic;
          if (body.address !== undefined) {
            clr.customerAddress = updated.city ? `${updated.address}, ${updated.city}` : updated.address;
          }
        }
      });
      saveDemoState(state);
      return { status: 'success', data: updated } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'Customer not found');
      const [removed] = state.customers.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: removed } as unknown as T;
    }
  }

  // ── Invoices ──────────────────────────────────────────────────────────
  if (path === '/invoices' && method === 'GET') {
    let list = [...state.invoices];
    const search = qs.get('search')?.trim().toLowerCase();
    if (search && search.length >= 1) {
      list = list.filter(
        (inv) =>
          inv.invoiceNumber?.toLowerCase().includes(search) ||
          inv.customerName?.toLowerCase().includes(search),
      );
    }
    const status = qs.get('status');
    if (status) list = list.filter((inv) => inv.status === status);
    const sortBy = qs.get('sortBy') || 'createdAt';
    const sortOrder = qs.get('sortOrder') || 'desc';
    list = sortItems(list, sortBy, sortOrder);
    const paged = paginate(list, qs.get('page'), qs.get('limit'));
    return { status: 'success', ...paged } as unknown as T;
  }

  if (path === '/invoices' && method === 'POST') {
    const items = Array.isArray(body.items) ? body.items : [];
    const amountPaidNum = parseFloat(String(body.amountPaid || '0')) || 0;
    const payments =
      amountPaidNum > 0 && body.paymentMethod
        ? [
            {
              id: `pay-${Date.now()}`,
              invoiceId: body.id,
              amount: String(body.amountPaid),
              method: body.paymentMethod,
              date: body.issueDate || new Date().toISOString().slice(0, 10),
              notes: 'Initial payment',
              createdAt: new Date().toISOString(),
            },
          ]
        : [];

    const created = {
      ...body,
      id: body.id || `M-INV-${Date.now()}`,
      items,
      payments,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Deduct stock quantities for sold products
    items.forEach((item: any) => {
      if (item.productId) {
        const p = state.products.find((prod) => prod.id === item.productId);
        if (p) {
          p.stockQuantity = Math.max(0, Number(p.stockQuantity || 0) - Number(item.quantity || 1));
        }
      }
    });

    state.invoices.unshift(created);
    saveDemoState(state);
    return { status: 'success', data: created } as unknown as T;
  }

  const invPayMatch = path.match(/^\/invoices\/([^/]+)\/payments$/);
  if (invPayMatch && method === 'POST') {
    const id = decodeURIComponent(invPayMatch[1]);
    const idx = state.invoices.findIndex((inv) => inv.id === id);
    if (idx === -1) throw new MockApiError(404, 'Invoice not found');
    const inv = state.invoices[idx];
    const payment = {
      id: body.id || `pay-${Date.now()}`,
      invoiceId: id,
      amount: String(body.amount),
      method: body.method,
      date: body.date || new Date().toISOString().slice(0, 10),
      reference: body.reference,
      notes: body.notes,
      createdAt: new Date().toISOString(),
    };
    inv.payments = [...(inv.payments || []), payment];
    const newAmountPaid = parseFloat(String(inv.amountPaid || 0)) + parseFloat(String(body.amount || 0));
    const newBalanceDue = parseFloat(String(inv.total || 0)) - newAmountPaid;
    inv.amountPaid = newAmountPaid.toFixed(2);
    inv.balanceDue = Math.max(0, newBalanceDue).toFixed(2);
    inv.status = newBalanceDue <= 0 ? 'paid' : 'partial';
    inv.paymentMethod = body.method;
    inv.updatedAt = new Date().toISOString();
    saveDemoState(state);
    return { status: 'success', data: { payment, invoice: inv } } as unknown as T;
  }

  const invMatch = path.match(/^\/invoices\/([^/]+)$/);
  if (invMatch) {
    const id = decodeURIComponent(invMatch[1]);
    const idx = state.invoices.findIndex((inv) => inv.id === id);
    if (method === 'GET') {
      if (idx === -1) throw new MockApiError(404, 'Invoice not found');
      return { status: 'success', data: state.invoices[idx] } as unknown as T;
    }
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'Invoice not found');
      state.invoices[idx] = {
        ...state.invoices[idx],
        ...body,
        items: body.items ?? state.invoices[idx].items,
        updatedAt: new Date().toISOString(),
      };
      saveDemoState(state);
      return { status: 'success', data: state.invoices[idx] } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'Invoice not found');
      const [removed] = state.invoices.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: removed } as unknown as T;
    }
  }

  // ── Clearances / Pawning ──────────────────────────────────────────────
  if (path === '/clearance' && method === 'GET') {
    let list = [...state.clearances];
    const search = qs.get('search')?.trim().toLowerCase();
    if (search && search.length >= 1) {
      list = list.filter(
        (c) =>
          c.clearanceNumber?.toLowerCase().includes(search) ||
          c.customerName?.toLowerCase().includes(search) ||
          c.customerNic?.toLowerCase().includes(search),
      );
    }
    const status = qs.get('status');
    if (status) list = list.filter((c) => c.status === status);
    const sortBy = qs.get('sortBy') || 'createdAt';
    const sortOrder = qs.get('sortOrder') || 'desc';
    list = sortItems(list, sortBy, sortOrder);
    const paged = paginate(list, qs.get('page'), qs.get('limit'));
    return { status: 'success', ...paged } as unknown as T;
  }

  if (path === '/clearance' && method === 'POST') {
    const items = Array.isArray(body.items) ? body.items : [];
    const amountPaidNum = parseFloat(String(body.amountPaid || '0')) || 0;
    const payments =
      amountPaidNum > 0 && body.paymentMethod
        ? [
            {
              id: `cpay-${Date.now()}`,
              clearanceId: body.id,
              amount: String(body.amountPaid),
              method: body.paymentMethod,
              date: body.issueDate || new Date().toISOString().slice(0, 10),
              notes: 'Initial payment',
              createdAt: new Date().toISOString(),
            },
          ]
        : [];
    const created = {
      ...body,
      id: body.id || `M-PWN-${Date.now()}`,
      items,
      payments,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    state.clearances.unshift(created);
    saveDemoState(state);
    return { status: 'success', data: created } as unknown as T;
  }

  const clrPayMatch = path.match(/^\/clearance\/([^/]+)\/payments$/);
  if (clrPayMatch && method === 'POST') {
    const id = decodeURIComponent(clrPayMatch[1]);
    const idx = state.clearances.findIndex((c) => c.id === id);
    if (idx === -1) throw new MockApiError(404, 'Clearance not found');
    const clr = state.clearances[idx];
    const payment = {
      id: body.id || `cpay-${id}-${Date.now()}`,
      clearanceId: id,
      amount: String(body.amount),
      method: body.method,
      date: body.date || new Date().toISOString().slice(0, 10),
      reference: body.reference,
      notes: body.notes,
      createdAt: new Date().toISOString(),
    };
    clr.payments = [...(clr.payments || []), payment];
    const newAmountPaid = parseFloat(String(clr.amountPaid || 0)) + parseFloat(String(body.amount || 0));
    const newBalanceDue = parseFloat(String(clr.total || 0)) - newAmountPaid;
    clr.amountPaid = newAmountPaid.toFixed(2);
    clr.balanceDue = Math.max(0, newBalanceDue).toFixed(2);
    clr.status = newBalanceDue <= 0 ? 'paid' : 'partial';
    clr.paymentMethod = body.method;
    clr.updatedAt = new Date().toISOString();
    saveDemoState(state);
    return { status: 'success', data: { payment, clearance: clr } } as unknown as T;
  }

  const clrRedeemMatch = path.match(/^\/clearance\/([^/]+)\/redeem$/);
  if (clrRedeemMatch && method === 'POST') {
    const id = decodeURIComponent(clrRedeemMatch[1]);
    const idx = state.clearances.findIndex((c) => c.id === id);
    if (idx === -1) throw new MockApiError(404, 'Pawn ticket not found');
    const clr = state.clearances[idx];
    const payment = {
      id: `cpay-redeem-${Date.now()}`,
      clearanceId: id,
      amount: String(body.amountPaid),
      method: body.paymentMethod,
      date: body.redemptionDate || new Date().toISOString().slice(0, 10),
      reference: body.reference,
      notes: body.notes || 'Redemption payment',
      createdAt: new Date().toISOString(),
    };
    clr.payments = [...(clr.payments || []), payment];
    const totalPaid = parseFloat(String(clr.amountPaid || 0)) + parseFloat(String(body.amountPaid || 0));
    clr.status = 'paid';
    clr.redemptionDate = body.redemptionDate || new Date().toISOString().slice(0, 10);
    clr.amountPaid = totalPaid.toFixed(2);
    clr.balanceDue = '0.00';
    clr.paymentMethod = body.paymentMethod;
    clr.updatedAt = new Date().toISOString();
    saveDemoState(state);
    return { status: 'success', data: clr } as unknown as T;
  }

  const clrMatch = path.match(/^\/clearance\/([^/]+)$/);
  if (clrMatch) {
    const id = decodeURIComponent(clrMatch[1]);
    const idx = state.clearances.findIndex((c) => c.id === id);
    if (method === 'GET') {
      if (idx === -1) throw new MockApiError(404, 'Clearance not found');
      return { status: 'success', data: state.clearances[idx] } as unknown as T;
    }
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'Clearance not found');
      state.clearances[idx] = {
        ...state.clearances[idx],
        ...body,
        items: body.items ?? state.clearances[idx].items,
        updatedAt: new Date().toISOString(),
      };
      saveDemoState(state);
      return { status: 'success', data: state.clearances[idx] } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'Clearance not found');
      const [removed] = state.clearances.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: removed } as unknown as T;
    }
  }

  // ── Gold Rates & Types ────────────────────────────────────────────────
  if (path === '/gold/rates' && method === 'GET') {
    return { status: 'success', data: state.goldRates } as unknown as T;
  }
  const goldRateMatch = path.match(/^\/gold\/rates\/([^/]+)$/);
  if (goldRateMatch && method === 'PUT') {
    const id = decodeURIComponent(goldRateMatch[1]);
    const idx = state.goldRates.findIndex((r) => r.id === id);
    if (idx === -1) throw new MockApiError(404, 'Gold rate not found');
    state.goldRates[idx] = { ...state.goldRates[idx], ...body };
    saveDemoState(state);
    return { status: 'success', data: state.goldRates[idx] } as unknown as T;
  }

  if (path === '/gold/types' && method === 'GET') {
    return { status: 'success', data: state.goldTypes } as unknown as T;
  }
  if (path === '/gold/types' && method === 'POST') {
    const created = {
      id: body.id || `gt-${Date.now()}`,
      karat: body.karat,
      purityPercentage: String(body.purityPercentage),
      description: body.description || '',
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      defaultWastagePercentage: String(body.defaultWastagePercentage || '8.00'),
      color: body.color || '#f59e0b',
    };
    state.goldTypes.push(created);
    saveDemoState(state);
    return { status: 'success', data: created } as unknown as T;
  }
  const goldTypeMatch = path.match(/^\/gold\/types\/([^/]+)$/);
  if (goldTypeMatch) {
    const id = decodeURIComponent(goldTypeMatch[1]);
    const idx = state.goldTypes.findIndex((t) => t.id === id);
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'Gold type config not found');
      state.goldTypes[idx] = { ...state.goldTypes[idx], ...body };
      saveDemoState(state);
      return { status: 'success', data: state.goldTypes[idx] } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'Gold type config not found');
      const [removed] = state.goldTypes.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: removed } as unknown as T;
    }
  }

  // ── Company ───────────────────────────────────────────────────────────
  if (path === '/company' && method === 'GET') {
    return { status: 'success', data: state.company } as unknown as T;
  }
  if (path === '/company' && method === 'PUT') {
    state.company = {
      ...state.company,
      ...body,
      updatedAt: new Date().toISOString(),
    };
    saveDemoState(state);
    return { status: 'success', data: state.company } as unknown as T;
  }

  // ── Counters ──────────────────────────────────────────────────────────
  if (path === '/counters' && method === 'GET') {
    const shopCode = qs.get('shopCode');
    const filtered = shopCode ? state.counters.filter((c) => c.shopCode === shopCode) : state.counters;
    return { status: 'success', data: filtered.map(formatCounter) } as unknown as T;
  }

  if (path === '/counters/next' && method === 'POST') {
    const entityType = String(body.entityType || 'invoice');
    const shopCode = String(body.shopCode || 'M');
    let counter = state.counters.find((c) => c.entityType === entityType && c.shopCode === shopCode);
    if (!counter) {
      counter = {
        id: `counter-${shopCode}-${entityType}`,
        entityType,
        shopCode,
        prefix: DEFAULT_PREFIXES[entityType] || entityType.toUpperCase().slice(0, 4),
        lastNumber: 0,
        paddingLength: 5,
      };
      state.counters.push(counter);
    }
    counter.lastNumber += 1;
    saveDemoState(state);
    const padded = String(counter.lastNumber).padStart(counter.paddingLength, '0');
    return {
      status: 'success',
      data: {
        entityType: counter.entityType,
        shopCode: counter.shopCode,
        prefix: counter.prefix,
        number: counter.lastNumber,
        formatted: `${shopCode}${padded}`,
        formattedId: `${shopCode}-${counter.prefix}-${padded}`,
      },
    } as unknown as T;
  }

  if (path === '/counters/init-shop' && method === 'POST') {
    const shopCode = String(body.shopCode || 'M');
    const existingTypes = new Set(
      state.counters.filter((c) => c.shopCode === shopCode).map((c) => c.entityType),
    );
    Object.keys(DEFAULT_PREFIXES).forEach((entityType) => {
      if (!existingTypes.has(entityType)) {
        state.counters.push({
          id: `counter-${shopCode}-${entityType}`,
          entityType,
          shopCode,
          prefix: DEFAULT_PREFIXES[entityType],
          lastNumber: 0,
          paddingLength: 5,
        });
      }
    });
    saveDemoState(state);
    return {
      status: 'success',
      data: state.counters.filter((c) => c.shopCode === shopCode).map(formatCounter),
    } as unknown as T;
  }

  const counterMatch = path.match(/^\/counters\/([^/]+)$/);
  if (counterMatch && method === 'PUT') {
    const entityType = decodeURIComponent(counterMatch[1]);
    const shopCode = String(body.shopCode || 'M');
    const counter = state.counters.find((c) => c.entityType === entityType && c.shopCode === shopCode);
    if (!counter) throw new MockApiError(404, 'Counter not found');
    if (body.prefix !== undefined) counter.prefix = body.prefix;
    if (body.paddingLength !== undefined) counter.paddingLength = Number(body.paddingLength);
    if (body.lastNumber !== undefined) counter.lastNumber = Number(body.lastNumber);
    saveDemoState(state);
    return { status: 'success', data: formatCounter(counter) } as unknown as T;
  }

  // ── Pawning Terms ─────────────────────────────────────────────────────
  if (path === '/pawning-terms' && method === 'GET') {
    const sorted = [...state.pawningTerms].sort((a, b) => a.sortOrder - b.sortOrder);
    return { status: 'success', data: sorted } as unknown as T;
  }
  if (path === '/pawning-terms/flat' && method === 'GET') {
    const lang = (qs.get('lang') || 'en') as 'en' | 'si' | 'ta';
    const sorted = [...state.pawningTerms].sort((a, b) => a.sortOrder - b.sortOrder);
    return {
      status: 'success',
      data: sorted.map((t) => t[lang] || t.en || '').filter(Boolean),
    } as unknown as T;
  }
  if (path === '/pawning-terms' && method === 'POST') {
    const maxGroup = state.pawningTerms.reduce((m, t) => Math.max(m, t.groupId), 0);
    const created = {
      groupId: body.groupId || maxGroup + 1,
      sortOrder: body.sortOrder || maxGroup + 1,
      en: body.en,
      si: body.si,
      ta: body.ta,
    };
    state.pawningTerms.push(created);
    saveDemoState(state);
    return { status: 'success', data: created } as unknown as T;
  }
  const termMatch = path.match(/^\/pawning-terms\/([^/]+)$/);
  if (termMatch) {
    const groupId = Number(termMatch[1]);
    const idx = state.pawningTerms.findIndex((t) => t.groupId === groupId);
    if (method === 'PUT') {
      if (idx === -1) throw new MockApiError(404, 'Pawning term not found');
      state.pawningTerms[idx] = { ...state.pawningTerms[idx], ...body, groupId };
      saveDemoState(state);
      return { status: 'success', data: state.pawningTerms[idx] } as unknown as T;
    }
    if (method === 'DELETE') {
      if (idx === -1) throw new MockApiError(404, 'Pawning term not found');
      state.pawningTerms.splice(idx, 1);
      saveDemoState(state);
      return { status: 'success', data: { deleted: groupId } } as unknown as T;
    }
  }

  // ── Optional Auxiliary Endpoints (Suppliers, GRNs, Repair Jobs) ───────
  if (path === '/suppliers' && method === 'GET') {
    return { status: 'success', data: state.suppliers } as unknown as T;
  }
  if (path === '/grns' && method === 'GET') {
    return { status: 'success', data: state.grns } as unknown as T;
  }
  if (path === '/repairs' && method === 'GET') {
    return { status: 'success', data: state.repairJobs } as unknown as T;
  }

  console.warn('[DEMO MOCK UNMATCHED]', method, path);
  throw new MockApiError(404, `Demo mock route not found: ${method} ${path}`);
}
