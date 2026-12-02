import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Minus,
  Trash2,
  Search,
  Gem,
  User,
  FileText,
  Printer,
  Save,
  X,
  DollarSign,
  CreditCard,
  Percent,
  Loader2,
  UserPlus,
  PackagePlus,
  Tag,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Combobox } from '../components/ui/Combobox';
import { Badge } from '../components/ui/Badge';
import { Modal, ModalContent, ModalFooter } from '../components/ui/Modal';
import { productsApi, customersApi, invoicesApi, countersApi, companyApi, categoriesApi } from '../services/api';
import { formatCurrency, formatWeight } from '../utils/formatters';
import { cn } from '../utils/cn';
import type { JewelleryItem, JewelleryCategory, Customer, Invoice, InvoiceItem, PaymentMethod, MetalType, GoldKarat } from '../types';

const metalTypes: MetalType[] = ['gold', 'silver', 'platinum', 'palladium', 'white-gold', 'rose-gold'];
const karats: GoldKarat[] = ['24K', '22K', '21K', '18K', '14K', '10K', '9K'];

const paymentMethods: PaymentMethod[] = ['cash', 'card', 'bank-transfer', 'cheque', 'credit'];

export function CreateInvoice() {
  const navigate = useNavigate();

  // API-loaded data
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [allProducts, setAllProducts] = useState<JewelleryItem[]>([]);

  // Customer selection
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);
  const customerSearchRef = useRef<HTMLDivElement>(null);

  // Product selection
  const [productSearchQuery, setProductSearchQuery] = useState('');
  const [showProductSearch, setShowProductSearch] = useState(false);
  const productSearchRef = useRef<HTMLDivElement>(null);

  // Close search dropdowns reliably on outside pointer press instead of racy onBlur timeouts
  useEffect(() => {
    const handleOutsidePress = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (customerSearchRef.current && !customerSearchRef.current.contains(target)) {
        setShowCustomerSearch(false);
      }
      if (productSearchRef.current && !productSearchRef.current.contains(target)) {
        setShowProductSearch(false);
      }
    };
    document.addEventListener('mousedown', handleOutsidePress);
    document.addEventListener('touchstart', handleOutsidePress);
    return () => {
      document.removeEventListener('mousedown', handleOutsidePress);
      document.removeEventListener('touchstart', handleOutsidePress);
    };
  }, []);

  // Invoice items
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);

  // Invoice details
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [taxRate, setTaxRate] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidAmount, setPaidAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Registration modals
  const [showNewCustomerModal, setShowNewCustomerModal] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({ name: '', businessName: '', phone: '', email: '', nic: '', address: '', city: '', creditLimit: 0 });
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  const [showNewProductModal, setShowNewProductModal] = useState(false);
  const [newProductForm, setNewProductForm] = useState<Partial<JewelleryItem>>({ name: '', sku: '', barcode: '', categoryId: '', metalType: 'gold', karat: '22K', metalWeight: 0, costPrice: 0, sellingPrice: 0, makingCharges: 0, stockQuantity: 1, reorderLevel: 2, description: '' });
  const [creatingProduct, setCreatingProduct] = useState(false);
  const [categories, setCategories] = useState<JewelleryCategory[]>([]);

  // Load customers & products from API
  useEffect(() => {
    customersApi.getAll({ isActive: 'true', limit: 100 }).then(res => {
      setAllCustomers(res.data.map((c: any) => ({
        ...c,
        totalPurchased: Number(c.totalPurchased),
        creditLimit: c.creditLimit ? Number(c.creditLimit) : undefined,
        creditBalance: c.creditBalance ? Number(c.creditBalance) : undefined,
      })));
    }).catch(() => toast.error('Failed to load customers'));

    productsApi.getAll({ isActive: 'true', limit: 100 }).then(res => {
      setAllProducts(res.data.map((p: any) => ({
        ...p,
        metalWeight: Number(p.metalWeight),
        metalPurity: p.metalPurity ? Number(p.metalPurity) : undefined,
        metalRate: Number(p.metalRate),
        makingCharges: Number(p.makingCharges),
        gemstoneValue: p.gemstoneValue ? Number(p.gemstoneValue) : undefined,
        otherCharges: p.otherCharges ? Number(p.otherCharges) : undefined,
        sellingPrice: Number(p.sellingPrice),
        costPrice: Number(p.costPrice),
        totalGemstoneWeight: p.totalGemstoneWeight ? Number(p.totalGemstoneWeight) : undefined,
      })));
    }).catch(() => toast.error('Failed to load products'));

    categoriesApi.getAll().then(res => {
      setCategories(res.data);
    }).catch(() => {});

    // Load default tax rate from company settings
    companyApi.get().then(res => {
      const rate = parseFloat(res.data.defaultTaxRate || '0');
      if (rate > 0) setTaxRate(rate);
    }).catch(() => {});
  }, []);

  // Filtered lists
  const filteredCustomers = useMemo(() => {
    return allCustomers.filter((customer) => {
      return (
        customer.name.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
        customer.phone?.includes(customerSearchQuery)
      );
    });
  }, [customerSearchQuery, allCustomers]);

  // Trigger customer suggestion API starting from the very first character typed
  useEffect(() => {
    if (customerSearchQuery.trim().length >= 1) {
      const timer = setTimeout(() => {
        customersApi.getAll({ search: customerSearchQuery.trim(), limit: 50 }).then(res => {
          setAllCustomers(prev => {
            const map = new Map(prev.map(c => [c.id, c]));
            res.data.forEach((c: any) => {
              map.set(c.id, {
                ...c,
                totalPurchased: Number(c.totalPurchased),
                creditLimit: c.creditLimit ? Number(c.creditLimit) : undefined,
                creditBalance: c.creditBalance ? Number(c.creditBalance) : undefined,
              });
            });
            return Array.from(map.values());
          });
        }).catch(() => {});
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [customerSearchQuery]);

  const getAvailableStock = useCallback((product: JewelleryItem) => {
    const invoiceItem = invoiceItems.find(item => item.productId === product.id);
    return product.stockQuantity - (invoiceItem?.quantity || 0);
  }, [invoiceItems]);

  const filteredProducts = useMemo(() => {
    return allProducts.filter(
      (product) =>
        (product.name.toLowerCase().includes(productSearchQuery.toLowerCase()) ||
          product.sku.toLowerCase().includes(productSearchQuery.toLowerCase()) ||
          product.barcode?.toLowerCase().includes(productSearchQuery.toLowerCase()))
    );
  }, [productSearchQuery, allProducts]);

  // Trigger product suggestion API starting from the very first character typed
  useEffect(() => {
    if (productSearchQuery.trim().length >= 1) {
      const timer = setTimeout(() => {
        productsApi.getAll({ search: productSearchQuery.trim(), limit: 50 }).then(res => {
          setAllProducts(prev => {
            const map = new Map(prev.map(p => [p.id, p]));
            res.data.forEach((p: any) => {
              map.set(p.id, {
                ...p,
                metalWeight: Number(p.metalWeight),
                metalPurity: p.metalPurity ? Number(p.metalPurity) : undefined,
                metalRate: Number(p.metalRate),
                makingCharges: Number(p.makingCharges),
                gemstoneValue: p.gemstoneValue ? Number(p.gemstoneValue) : undefined,
                otherCharges: p.otherCharges ? Number(p.otherCharges) : undefined,
                sellingPrice: Number(p.sellingPrice),
                costPrice: Number(p.costPrice),
                totalGemstoneWeight: p.totalGemstoneWeight ? Number(p.totalGemstoneWeight) : undefined,
              });
            });
            return Array.from(map.values());
          });
        }).catch(() => {});
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [productSearchQuery]);

  // Calculate totals
  const subtotal = invoiceItems.reduce((sum, item) => sum + item.total, 0);
  const discountAmount =
    discountType === 'percentage' ? (subtotal * discount) / 100 : discount;
  const taxableAmount = subtotal - discountAmount;
  const taxAmount = (taxableAmount * taxRate) / 100;
  const total = taxableAmount + taxAmount;
  const balanceDue = total - paidAmount;

  // Auto-update paid amount when total changes (for non-credit methods)
  useEffect(() => {
    if (paymentMethod !== 'credit') {
      setPaidAmount(total);
    }
  }, [total, paymentMethod]);

  const handleSelectCustomer = (customer: Customer) => {
    setSelectedCustomer(customer);
    setShowCustomerSearch(false);
    setCustomerSearchQuery('');
  };

  const handleCreateNewCustomer = async () => {
    if (!newCustomerForm.name.trim() || !newCustomerForm.phone.trim()) { toast.error('Customer name and phone are required'); return; }
    setCreatingCustomer(true);
    try {
      const shopCode = localStorage.getItem('shopCode') || 'A';
      const counterRes = await countersApi.getNext('customer', shopCode);
      const res = await customersApi.create({
        id: counterRes.data.formattedId.toLowerCase(), name: newCustomerForm.name, phone: newCustomerForm.phone,
        nic: newCustomerForm.nic || null, email: newCustomerForm.email || null, businessName: newCustomerForm.businessName || null,
        address: newCustomerForm.address || null, city: newCustomerForm.city || null,
        registrationDate: new Date().toISOString().split('T')[0], totalPurchased: '0', customerType: 'retail',
        creditLimit: newCustomerForm.creditLimit ? String(newCustomerForm.creditLimit) : '0', creditBalance: '0', isActive: true,
      });
      const nc = { ...res.data, totalPurchased: Number(res.data.totalPurchased), creditLimit: res.data.creditLimit ? Number(res.data.creditLimit) : 0, creditBalance: res.data.creditBalance ? Number(res.data.creditBalance) : 0 };
      setAllCustomers((prev) => [...prev, nc]); handleSelectCustomer(nc);
      setShowNewCustomerModal(false); setNewCustomerForm({ name: '', businessName: '', phone: '', email: '', nic: '', address: '', city: '', creditLimit: 0 });
      toast.success('Customer created successfully');
    } catch (err: any) { toast.error(err.message || 'Failed to create customer'); } finally { setCreatingCustomer(false); }
  };

  const handleCreateNewProduct = async () => {
    if (!newProductForm.name || !newProductForm.categoryId) { toast.error('Product name and category are required'); return; }
    setCreatingProduct(true);
    try {
      const shopCode = localStorage.getItem('shopCode') || 'A';
      const counterRes = await countersApi.getNext('product', shopCode);
      const res = await productsApi.create({
        id: counterRes.data.formattedId.toLowerCase(), sku: newProductForm.sku || counterRes.data.formatted,
        name: newProductForm.name, description: newProductForm.description || null, barcode: newProductForm.barcode || null,
        categoryId: newProductForm.categoryId, metalType: newProductForm.metalType || 'gold', karat: newProductForm.karat || '22K',
        metalWeight: String(newProductForm.metalWeight || 0), metalRate: '0', makingCharges: '0',
        sellingPrice: String(newProductForm.sellingPrice || 0), costPrice: String(newProductForm.costPrice || 0),
        stockQuantity: newProductForm.stockQuantity || 1, reorderLevel: 0, isActive: true,
      });
      const np: JewelleryItem = { ...res.data, metalWeight: Number(res.data.metalWeight), metalPurity: res.data.metalPurity ? Number(res.data.metalPurity) : undefined, sellingPrice: Number(res.data.sellingPrice), costPrice: Number(res.data.costPrice), metalRate: Number(res.data.metalRate), makingCharges: 0, stockQuantity: Number(res.data.stockQuantity), reorderLevel: 0 };
      setAllProducts((prev) => [...prev, np]); handleAddProduct(np);
      setShowNewProductModal(false); setNewProductForm({ name: '', sku: '', barcode: '', categoryId: '', metalType: 'gold', karat: '22K', metalWeight: 0, costPrice: 0, sellingPrice: 0, makingCharges: 0, stockQuantity: 1, reorderLevel: 0, description: '' });
      toast.success('Product registered and added');
    } catch (err: any) { toast.error(err.message || 'Failed to create product'); } finally { setCreatingProduct(false); }
  };

  const handleAddProduct = (product: JewelleryItem) => {
    const availableStock = getAvailableStock(product);
    if (availableStock <= 0) {
      toast.error(`"${product.name}" is out of stock! Cannot add more.`);
      return;
    }

    const existingItem = invoiceItems.find((item) => item.productId === product.id);

    if (existingItem) {
      setInvoiceItems((prev) =>
        prev.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
                total: (item.quantity + 1) * item.unitPrice,
              }
            : item
        )
      );
    } else {
      const newItem: InvoiceItem = {
        id: `item-${Date.now()}`,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        description: `${product.metalType} ${product.karat || ''} - ${formatWeight(product.metalWeight)}`,
        quantity: 1,
        unitPrice: product.sellingPrice,
        discount: 0,
        total: product.sellingPrice,
        metalWeight: product.metalWeight,
        metalType: product.metalType,
        karat: product.karat,
      };
      setInvoiceItems((prev) => [...prev, newItem]);
    }
    setShowProductSearch(false);
    setProductSearchQuery('');
  };

  const handleUpdateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      setInvoiceItems((prev) => prev.filter((item) => item.productId !== productId));
    } else {
      const product = allProducts.find(p => p.id === productId);
      if (product && quantity > product.stockQuantity) {
        toast.error(`Only ${product.stockQuantity} available for "${product.name}"`);
        return;
      }
      setInvoiceItems((prev) =>
        prev.map((item) =>
          item.productId === productId
            ? { ...item, quantity, total: quantity * item.unitPrice }
            : item
        )
      );
    }
  };

  const handleRemoveItem = (productId: string) => {
    setInvoiceItems((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleSaveInvoice = async (status: 'draft' | 'pending') => {
    if (!selectedCustomer || invoiceItems.length === 0) {
      toast.error('Please select a customer and add at least one item');
      return;
    }

    const finalStatus = status === 'draft' ? 'draft' : (paidAmount >= total ? 'paid' : 'pending');

    setSaving(true);
    try {
      // Get next invoice number from server (atomic, multi-user safe)
      const shopCode = localStorage.getItem('shopCode') || 'A';
      const counterRes = await countersApi.getNext('invoice', shopCode);
      const invoiceNumber = counterRes.data.formatted;
      const invoiceId = counterRes.data.formattedId.toLowerCase();

      const invoicePayload = {
        id: invoiceId,
        invoiceNumber,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        customerAddress: selectedCustomer.address,
        items: invoiceItems.map(item => ({
          ...item,
          unitPrice: item.unitPrice.toFixed(2),
          total: item.total.toFixed(2),
          metalWeight: item.metalWeight?.toString() ?? null,
          originalPrice: item.originalPrice?.toFixed(2) ?? null,
          discount: item.discount?.toFixed(2) ?? null,
        })),
        subtotal: subtotal.toFixed(2),
        discount: discountAmount.toFixed(2),
        discountType: discountAmount > 0 ? discountType : null,
        tax: taxAmount.toFixed(2),
        taxRate: taxRate > 0 ? taxRate.toFixed(2) : null,
        total: total.toFixed(2),
        amountPaid: paidAmount.toFixed(2),
        balanceDue: balanceDue.toFixed(2),
        status: finalStatus,
        paymentMethod: paidAmount > 0 ? paymentMethod : null,
        notes: notes || null,
        issueDate: new Date().toISOString().split('T')[0],
      };

      await invoicesApi.create(invoicePayload);

      // Update product stock for each invoice item
      try {
        await Promise.all(
          invoiceItems.map(item => {
            const product = allProducts.find(p => p.id === item.productId);
            if (product) {
              const newStock = product.stockQuantity - item.quantity;
              return productsApi.updateStock(item.productId, Math.max(0, newStock));
            }
          })
        );
        // Refresh product list so stock is up-to-date
        const productsRes = await productsApi.getAll();
        setAllProducts(productsRes.data.map((p: any) => ({
          ...p,
          metalWeight: Number(p.metalWeight),
          metalPurity: p.metalPurity ? Number(p.metalPurity) : undefined,
          metalRate: Number(p.metalRate),
          makingCharges: Number(p.makingCharges),
          gemstoneValue: p.gemstoneValue ? Number(p.gemstoneValue) : undefined,
          otherCharges: p.otherCharges ? Number(p.otherCharges) : undefined,
          sellingPrice: Number(p.sellingPrice),
          costPrice: Number(p.costPrice),
          totalGemstoneWeight: p.totalGemstoneWeight ? Number(p.totalGemstoneWeight) : undefined,
        })));
      } catch {
        toast.error('Invoice created but stock update failed. Please update stock manually.');
      }

      if (status === 'draft') {
        toast.success('Invoice saved as draft');
        navigate('/invoices');
        return;
      }

      toast.success('Invoice created successfully');

      // Build invoice object for print
      const invoice: Invoice = {
        id: invoiceId,
        invoiceNumber,
        customerId: selectedCustomer.id,
        customerName: selectedCustomer.name,
        customerPhone: selectedCustomer.phone,
        customerAddress: selectedCustomer.address,
        items: invoiceItems,
        subtotal,
        discount: discountAmount,
        tax: taxAmount,
        total,
        amountPaid: paidAmount,
        balanceDue,
        status: finalStatus,
        paymentMethod: paidAmount > 0 ? paymentMethod : undefined,
        notes,
        issueDate: new Date().toISOString().split('T')[0],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Store invoice in localStorage for print page to access
      localStorage.setItem('printInvoice', JSON.stringify(invoice));

      // Open print preview in new tab (respecting subpath BASE_URL in demo mode)
      const basePrefix = import.meta.env.BASE_URL.replace(/\/$/, '');
      window.open(`${basePrefix}/invoices/${invoiceId}/print`, '_blank');

      navigate('/invoices');
    } catch (err: any) {
      toast.error(err.message || 'Failed to create invoice');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" onClick={() => navigate('/invoices')}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 dark:text-slate-100">Create Invoice</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Create a new sales invoice</p>
          </div>
        </div>
        <div className="flex gap-2 sm:gap-3">
          <Button variant="outline" size="sm" className="flex-1 sm:flex-none sm:size-default" onClick={() => handleSaveInvoice('draft')} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span className="hidden sm:inline">Save Draft</span>
            <span className="sm:hidden">Draft</span>
          </Button>
          <Button variant="gold" size="sm" className="flex-1 sm:flex-none sm:size-default" onClick={() => handleSaveInvoice('pending')} disabled={saving}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            <span className="hidden sm:inline">Create Invoice</span>
            <span className="sm:hidden">Create</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Customer Selection */}
          <Card className={cn('relative overflow-visible', showCustomerSearch ? 'z-50' : 'z-30')}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <User className="w-5 h-5 text-blue-400" />
                Customer
              </CardTitle>
            </CardHeader>
            <CardContent>
              {selectedCustomer ? (
                <div className="flex items-center justify-between p-4 rounded-lg bg-slate-100 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500/20 to-purple-500/10 flex items-center justify-center border border-blue-500/20">
                      <span className="text-lg font-semibold text-blue-400">
                        {selectedCustomer.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                      </span>
                    </div>
                    <div>
                      <p className="font-medium text-slate-800 dark:text-slate-200">
                        {selectedCustomer.name}
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-400">{selectedCustomer.phone}</p>
                      {selectedCustomer.customerType !== 'retail' && (
                        <Badge variant="gold" className="mt-1">
                          {selectedCustomer.customerType.toUpperCase()}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedCustomer(null)}>
                    <X className="w-4 h-4" />
                    Change
                  </Button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <div ref={customerSearchRef} className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none z-10" />
                  <Input
                    placeholder="Search customer by name or phone..."
                    value={customerSearchQuery}
                    onChange={(e) => {
                      setCustomerSearchQuery(e.target.value);
                      setShowCustomerSearch(true);
                    }}
                    onFocus={() => setShowCustomerSearch(true)}
                    className="pl-10"
                  />
                  {showCustomerSearch && customerSearchQuery && (
                    <div className="absolute z-[9999] w-full mt-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl max-h-72 overflow-y-auto">
                      {filteredCustomers.length > 0 ? (
                        filteredCustomers.map((customer) => (
                          <button
                            type="button"
                            key={customer.id}
                            className="w-full flex items-center gap-3 p-4 hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors text-left border-b border-slate-100 dark:border-slate-700/50 last:border-b-0"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectCustomer(customer);
                            }}
                          >
                            <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center shrink-0">
                              <span className="text-sm font-medium text-blue-400">
                                {customer.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                              </span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                                {customer.name}
                              </p>
                              <p className="text-xs text-slate-600 dark:text-slate-400">{customer.phone}</p>
                            </div>

                          </button>
                        ))
                      ) : (
                        <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                          <User className="w-8 h-8 mx-auto mb-2 opacity-50" />
                          <p>No customers found</p>
                        </div>
                      )}
                    </div>
                  )}
                  </div>
                  <Button variant="outline" className="shrink-0 gap-1.5" onClick={() => setShowNewCustomerModal(true)} title="Register New Customer">
                    <UserPlus className="w-4 h-4" />
                    <span className="hidden sm:inline">New</span>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Product Selection */}
          <Card className={cn('relative overflow-visible', showProductSearch ? 'z-50' : 'z-20')}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Gem className="w-5 h-5 text-amber-400" />
                Items
                {invoiceItems.length > 0 && (
                  <span className="ml-1 px-2 py-0.5 text-xs font-semibold bg-amber-500/15 text-amber-500 rounded-full">
                    {invoiceItems.length}
                  </span>
                )}
              </CardTitle>
            </CardHeader>

            {/* Full-width search bar */}
            <div ref={productSearchRef} className="relative px-5 pb-4 -mt-2">
              <div className="flex gap-2">
              <div className="relative flex-1 group">
                <div className="relative flex items-center rounded-2xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-800/60 shadow-sm group-focus-within:border-amber-500/50 transition-colors duration-200 overflow-hidden">
                  {/* Left icon */}
                  <div className="pl-5 pr-3 flex items-center shrink-0">
                    <Search className="w-5 h-5 text-slate-400 group-focus-within:text-amber-500 transition-colors duration-300" />
                  </div>
                  {/* Input */}
                  <input
                    type="text"
                    placeholder="Search and add products by name, SKU, or barcode..."
                    value={productSearchQuery}
                    onChange={(e) => {
                      setProductSearchQuery(e.target.value);
                      setShowProductSearch(true);
                    }}
                    onFocus={() => setShowProductSearch(true)}
                    className="flex-1 py-4 pr-4 text-sm bg-transparent text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
                  />
                  {/* Right: clear button or gem icon */}
                  <div className="pr-4 flex items-center gap-2 shrink-0">
                    {productSearchQuery ? (
                      <button
                        type="button"
                        onMouseDown={(e) => { e.preventDefault(); setProductSearchQuery(''); setShowProductSearch(false); }}
                        className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : (
                      <Gem className="w-4 h-4 text-slate-300 dark:text-slate-600 group-focus-within:text-amber-400 transition-colors duration-300" />
                    )}
                  </div>
                </div>
              </div>
              <Button variant="outline" className="shrink-0 gap-1.5 self-center" onClick={() => setShowNewProductModal(true)} title="Register New Product">
                <PackagePlus className="w-4 h-4" />
                <span className="hidden sm:inline">New</span>
              </Button>
              </div>

              {/* Dropdown results */}
              {showProductSearch && productSearchQuery && (
                <div className="absolute z-[9999] left-5 right-5 mt-1.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xl max-h-72 overflow-y-auto">
                  {filteredProducts.length > 0 ? (
                    <>
                      <div className="px-4 py-2 border-b border-slate-100 dark:border-slate-700/50">
                        <p className="text-xs font-medium text-slate-400 dark:text-slate-500">
                          {filteredProducts.length} product{filteredProducts.length !== 1 ? 's' : ''} found
                        </p>
                      </div>
                      {filteredProducts.map((product) => {
                        const availableStock = getAvailableStock(product);
                        const isOutOfStock = availableStock <= 0;
                        return (
                          <button
                            type="button"
                            key={product.id}
                            className={`w-full flex items-center gap-3 px-4 py-3 transition-colors text-left border-b border-slate-100 dark:border-slate-700/50 last:border-b-0 ${
                              isOutOfStock
                                ? 'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-800/30'
                                : 'hover:bg-amber-50 dark:hover:bg-amber-500/5'
                            }`}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleAddProduct(product);
                            }}
                          >
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                              isOutOfStock
                                ? 'bg-slate-200/50 dark:bg-slate-700/30 border-slate-300/30'
                                : 'bg-gradient-to-br from-amber-400/20 to-yellow-500/10 border-amber-400/20'
                            }`}>
                              <Gem className={`w-5 h-5 ${isOutOfStock ? 'text-slate-400' : 'text-amber-400'}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{product.name}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {product.sku} • {formatWeight(product.metalWeight)}
                                <span className={`ml-2 font-medium ${isOutOfStock ? 'text-red-500' : availableStock <= 2 ? 'text-red-400' : 'text-emerald-500'}`}>
                                  {isOutOfStock ? 'Out of stock' : `${availableStock} available`}
                                </span>
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-bold text-amber-500">{formatCurrency(product.sellingPrice)}</p>
                              <p className={`text-xs mt-0.5 ${isOutOfStock ? 'text-red-400 font-medium' : 'text-slate-400'}`}>
                                {isOutOfStock ? 'unavailable' : 'tap to add'}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </>
                  ) : (
                    <div className="p-8 text-center">
                      <Gem className="w-10 h-10 mx-auto mb-3 text-slate-300 dark:text-slate-600" />
                      <p className="font-medium text-slate-600 dark:text-slate-400">No products found</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Try a different name, SKU, or barcode</p>
                    </div>
                  )}
                </div>
              )}
            </div>
            <CardContent>
              {invoiceItems.length > 0 ? (
                <div className="space-y-3">
                  {invoiceItems.map((item, index) => (
                    <div
                      key={item.productId}
                      className="group relative rounded-xl bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-800/60 dark:to-slate-800/30 border border-slate-200/60 dark:border-slate-700/40 hover:border-amber-400/30 transition-all duration-200 overflow-hidden"
                    >
                      {/* Item number accent */}
                      <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-amber-400 to-amber-600 rounded-l-xl" />

                      <div className="p-3 sm:p-4 pl-4 sm:pl-5">
                        {/* Top row: Product info + delete */}
                        <div className="flex items-start gap-3">
                          <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-lg bg-gradient-to-br from-amber-400/20 to-yellow-500/10 flex items-center justify-center shrink-0 border border-amber-400/20">
                            <span className="text-xs sm:text-sm font-bold text-amber-500">{index + 1}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-sm sm:text-base text-slate-800 dark:text-slate-200 truncate">{item.productName}</p>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.description}</p>
                          </div>
                          <button
                            onClick={() => handleRemoveItem(item.productId!)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Bottom row: Quantity + Price */}
                        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-200/50 dark:border-slate-700/30">
                          <div className="flex items-center gap-1.5 sm:gap-2">
                            <Button
                              variant="outline"
                              size="icon"
                              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg"
                              onClick={() => handleUpdateQuantity(item.productId!, item.quantity - 1)}
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </Button>
                            <span className="w-8 sm:w-10 text-center font-bold text-sm sm:text-base text-slate-800 dark:text-slate-200">{item.quantity}</span>
                            <Button
                              variant="outline"
                              size="icon"
                              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg"
                              onClick={() => handleUpdateQuantity(item.productId!, item.quantity + 1)}
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>
                            <span className="text-xs text-slate-400 ml-1 hidden sm:inline">@ {formatCurrency(item.unitPrice)}</span>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-sm sm:text-base text-amber-500">
                              {formatCurrency(item.total)}
                            </p>
                            <p className="text-xs text-slate-400 sm:hidden">
                              @ {formatCurrency(item.unitPrice)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Items total bar */}
                  <div className="flex items-center justify-between px-4 py-2.5 rounded-lg bg-amber-500/5 border border-amber-500/10">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {invoiceItems.length} item{invoiceItems.length !== 1 ? 's' : ''} · {invoiceItems.reduce((sum, i) => sum + i.quantity, 0)} unit{invoiceItems.reduce((sum, i) => sum + i.quantity, 0) !== 1 ? 's' : ''}
                    </span>
                    <span className="text-sm font-bold text-amber-500">{formatCurrency(subtotal)}</span>
                  </div>
                </div>
              ) : (
                <div className="p-8 sm:p-12 text-center border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-amber-500/10 flex items-center justify-center">
                    <Gem className="w-8 h-8 text-amber-400/60" />
                  </div>
                  <p className="font-medium text-slate-600 dark:text-slate-400">No items added yet</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">Search and add products above</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar - Summary */}
        <div className="space-y-6">
          {/* Discount & Tax */}
          <Card>
            <CardHeader>
              <CardTitle>Adjustments</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input
                  label="Discount"
                  type="number"
                  value={discount}
                  onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => { if (e.target.value === '0') setDiscount('' as any); }}
                  onBlur={(e) => { if (e.target.value === '' || e.target.value === null) setDiscount(0); }}
                  className="flex-1"
                />
                <div className="w-28">
                  <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5 opacity-0">
                    Type
                  </label>
                  <Combobox
                    value={discountType}
                    onChange={(val) => setDiscountType(val as 'percentage' | 'fixed')}
                    options={[
                      { value: 'percentage', label: '%', icon: <Percent className="w-4 h-4" /> },
                      { value: 'fixed', label: 'Fixed', icon: <DollarSign className="w-4 h-4" /> }
                    ]}
                    placeholder="Type"
                  />
                </div>
              </div>
              <Input
                label="Tax Rate (%)"
                type="number"
                value={taxRate}
                onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                onFocus={(e) => { if (e.target.value === '0') setTaxRate('' as any); }}
                onBlur={(e) => { if (e.target.value === '' || e.target.value === null) setTaxRate(0); }}
              />
            </CardContent>
          </Card>

          {/* Payment */}
          <Card>
            <CardHeader>
              <CardTitle>Payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">
                  Payment Method
                </label>
                <Combobox
                  value={paymentMethod}
                  onChange={(val) => {
                    const method = val as PaymentMethod;
                    setPaymentMethod(method);
                    if (method === 'credit') {
                      setPaidAmount(0);
                    } else {
                      setPaidAmount(total);
                    }
                  }}
                  options={paymentMethods.map((method) => ({
                    value: method,
                    label: method.replace('-', ' ').split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
                    icon: method === 'cash' ? <DollarSign className="w-4 h-4" /> : <CreditCard className="w-4 h-4" />
                  }))}
                  placeholder="Select payment method..."
                />
              </div>
              <Input
                label="Amount Paid"
                type="number"
                value={paidAmount}
                onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                onFocus={(e) => { if (e.target.value === '0') setPaidAmount('' as any); }}
                onBlur={(e) => { if (e.target.value === '' || e.target.value === null) setPaidAmount(0); }}
                max={total}
              />
            </CardContent>
          </Card>

          {/* Summary */}
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Subtotal</span>
                  <span className="text-slate-800 dark:text-slate-200">{formatCurrency(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-400">
                      Discount {discountType === 'percentage' && `(${discount}%)`}
                    </span>
                    <span className="text-red-500 dark:text-red-400">-{formatCurrency(discountAmount)}</span>
                  </div>
                )}
                {taxAmount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600 dark:text-slate-400">Tax ({taxRate}%)</span>
                    <span className="text-slate-800 dark:text-slate-200">{formatCurrency(taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-lg font-bold pt-3 border-t border-slate-200 dark:border-slate-700">
                  <span className="text-slate-800 dark:text-slate-200">Total</span>
                  <span className="text-amber-500 dark:text-amber-400">{formatCurrency(total)}</span>
                </div>
                {paidAmount > 0 && (
                  <>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-600 dark:text-slate-400">Paid</span>
                      <span className="text-emerald-500 dark:text-emerald-400">{formatCurrency(paidAmount)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-medium">
                      <span className="text-slate-600 dark:text-slate-400">Balance Due</span>
                      <span className="text-amber-500 dark:text-amber-400">{formatCurrency(balanceDue)}</span>
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Notes */}
          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <textarea
                className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-700/50 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 resize-none"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add notes to this invoice..."
              />
            </CardContent>
          </Card>
        </div>
      </div>

      {/* New Customer Modal */}
      <Modal isOpen={showNewCustomerModal} onClose={() => setShowNewCustomerModal(false)} title="Register Customer" size="lg">
        <ModalContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Full Name" value={newCustomerForm.name} onChange={(e) => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })} placeholder="e.g., Kamal Perera" required />
            <Input label="Business Name" value={newCustomerForm.businessName} onChange={(e) => setNewCustomerForm({ ...newCustomerForm, businessName: e.target.value })} placeholder="e.g., Silva Jewellers (optional)" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="Phone Number" value={newCustomerForm.phone} onChange={(e) => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })} placeholder="e.g., 0771234567" required />
            <Input label="Email" type="email" value={newCustomerForm.email} onChange={(e) => setNewCustomerForm({ ...newCustomerForm, email: e.target.value })} placeholder="e.g., kamal@example.com" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input label="NIC Number" value={newCustomerForm.nic} onChange={(e) => setNewCustomerForm({ ...newCustomerForm, nic: e.target.value })} placeholder="e.g., 932345678V or 200012345678" />
            <div className="w-full md:col-span-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Address</label>
              <textarea
                rows={3}
                value={newCustomerForm.address}
                onChange={(e) => setNewCustomerForm({ ...newCustomerForm, address: e.target.value })}
                placeholder="Street address"
                className="flex w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/50 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-400 dark:hover:border-slate-600 focus:outline-none focus:ring-1 focus:ring-amber-500/30 focus:border-amber-500/60 transition-all duration-200 resize-none"
              />
            </div>
            <Input label="City" value={newCustomerForm.city} onChange={(e) => setNewCustomerForm({ ...newCustomerForm, city: e.target.value })} placeholder="e.g., Colombo" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Credit Limit"
              type="number"
              value={newCustomerForm.creditLimit}
              onChange={(e) => setNewCustomerForm({ ...newCustomerForm, creditLimit: parseFloat(e.target.value) || 0 })}
              onFocus={(e) => { if (e.target.value === '0') setNewCustomerForm({ ...newCustomerForm, creditLimit: '' as any }); }}
              onBlur={(e) => { if (e.target.value === '' || e.target.value === null) setNewCustomerForm({ ...newCustomerForm, creditLimit: 0 }); }}
              placeholder="0"
            />
          </div>
        </ModalContent>
        <ModalFooter>
          <Button variant="ghost" onClick={() => { setShowNewCustomerModal(false); setNewCustomerForm({ name: '', businessName: '', phone: '', email: '', nic: '', address: '', city: '', creditLimit: 0 }); }} disabled={creatingCustomer}>Cancel</Button>
          <Button variant="gold" onClick={handleCreateNewCustomer} disabled={creatingCustomer || !newCustomerForm.name.trim() || !newCustomerForm.phone.trim()}>
            {creatingCustomer && <Loader2 className="w-4 h-4 animate-spin" />} Add Customer
          </Button>
        </ModalFooter>
      </Modal>

      {/* New Product Modal */}
      <Modal isOpen={showNewProductModal} onClose={() => setShowNewProductModal(false)} title="Add New Product" size="lg">
        <ModalContent className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Product Name</label>
              <Input value={newProductForm.name ?? ''} onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })} placeholder="e.g., Gold Wedding Ring" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">SKU</label>
              <Input value={newProductForm.sku ?? ''} onChange={(e) => setNewProductForm({ ...newProductForm, sku: e.target.value })} placeholder="e.g., GWR-001" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Barcode</label>
              <Input value={newProductForm.barcode ?? ''} onChange={(e) => setNewProductForm({ ...newProductForm, barcode: e.target.value })} placeholder="e.g., 8901234567890" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Category *</label>
              <Combobox
                value={newProductForm.categoryId}
                onChange={(val) => setNewProductForm({ ...newProductForm, categoryId: val })}
                options={[
                  { value: '', label: 'Select Category', icon: <Tag className="w-4 h-4" /> },
                  ...categories.map((cat) => ({ value: cat.id, label: cat.name, icon: <Tag className="w-4 h-4" /> }))
                ]}
                placeholder="Select category..."
              />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Metal Type</label>
              <Combobox
                value={newProductForm.metalType}
                onChange={(val) => setNewProductForm({ ...newProductForm, metalType: val as MetalType })}
                options={metalTypes.map((metal) => ({ value: metal, label: metal.charAt(0).toUpperCase() + metal.slice(1).replace('-', ' '), icon: <Gem className="w-4 h-4" /> }))}
                placeholder="Select metal type..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Karat</label>
              <Combobox
                value={newProductForm.karat}
                onChange={(val) => setNewProductForm({ ...newProductForm, karat: val as GoldKarat })}
                options={karats.map((k) => ({ value: k, label: k, icon: <Gem className="w-4 h-4" /> }))}
                placeholder="Select karat..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Metal Weight (g)</label>
              <Input type="number" step="0.01" value={newProductForm.metalWeight} onChange={(e) => setNewProductForm({ ...newProductForm, metalWeight: parseFloat(e.target.value) || 0 })} />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Cost Price</label>
              <Input type="number" value={newProductForm.costPrice} onChange={(e) => setNewProductForm({ ...newProductForm, costPrice: parseFloat(e.target.value) || 0 })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Selling Price</label>
              <Input type="number" value={newProductForm.sellingPrice} onChange={(e) => setNewProductForm({ ...newProductForm, sellingPrice: parseFloat(e.target.value) || 0 })} />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Stock Quantity</label>
            <Input type="number" value={newProductForm.stockQuantity} onChange={(e) => setNewProductForm({ ...newProductForm, stockQuantity: parseInt(e.target.value) || 0 })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-300 mb-1.5">Description</label>
            <textarea className="w-full px-4 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/50 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-200 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/50 resize-none" rows={3} value={newProductForm.description ?? ''} onChange={(e) => setNewProductForm({ ...newProductForm, description: e.target.value })} placeholder="Enter product description..." />
          </div>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => { setShowNewProductModal(false); setNewProductForm({ name: '', sku: '', barcode: '', categoryId: '', metalType: 'gold', karat: '22K', metalWeight: 0, costPrice: 0, sellingPrice: 0, makingCharges: 0, stockQuantity: 1, reorderLevel: 2, description: '' }); }} disabled={creatingProduct}>Cancel</Button>
          <Button variant="gold" onClick={handleCreateNewProduct} disabled={creatingProduct || !newProductForm.name?.trim() || !newProductForm.categoryId}>
            {creatingProduct && <Loader2 className="w-4 h-4 animate-spin" />} Add Product
          </Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
