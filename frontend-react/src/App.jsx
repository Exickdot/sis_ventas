import { useState, useEffect, useCallback } from 'react'
import './index.css'

// Los datos de productos ahora vienen de MySQL

// Los datos de clientes también vienen de MySQL

// Los datos de productos, clientes y ventas ahora vienen de la base de datos (Aiven MySQL)

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authToken, setAuthToken] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [activeView, setActiveView] = useState('dashboard');
  const [serverStatus, setServerStatus] = useState('ESPERANDO CONEXION AL SERVIDOR...');
  const [isServerOk, setIsServerOk] = useState(false);
  const [userRole, setUserRole] = useState('');
  const [realName, setRealName] = useState('');
  const [productos, setProductos] = useState([]);
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [newProduct, setNewProduct] = useState({ codigo: '', nombre: '', precio_venta: '', stock: '' });

  const [clientes, setClientes] = useState([]);
  const [showClientModal, setShowClientModal] = useState(false);
  const [editingClientId, setEditingClientId] = useState(null);
  const [newClient, setNewClient] = useState({ nombre: '', tipo_documento: 'DNI', num_documento: '', telefono: '', email: '', direccion: '' });

  const [cart, setCart] = useState([]);
  const [posClient, setPosClient] = useState('');
  const [posProduct, setPosProduct] = useState('');
  const [posQuantity, setPosQuantity] = useState(1);
  const [posTipoComprobante, setPosTipoComprobante] = useState('Boleta');

  const [ventas, setVentas] = useState([]);

  // Estados de busqueda/filtrado
  const [searchProduct, setSearchProduct] = useState('');
  const [searchClient, setSearchClient] = useState('');
  const [searchSale, setSearchSale] = useState('');

  const handleLogout = useCallback((message = '') => {
    setAuthToken('');
    setIsAuthenticated(false);
    setUserRole('');
    setRealName('');
    setCart([]);
    setProductos([]);
    setClientes([]);
    setVentas([]);
    setPosClient('');
    setPosProduct('');
    setActiveView('dashboard');
    setPassword('');
    setLoginError(message);
  }, []);

  const authFetch = useCallback(async (path, options = {}) => {
    const headers = {
      ...(options.headers || {}),
      Authorization: `Bearer ${authToken}`,
    };
    const response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
    if (response.status === 401) {
      handleLogout("Tu sesión ha expirado. Inicia sesión nuevamente.");
    }
    return response;
  }, [authToken, handleLogout]);

  const fetchProductos = async () => {
    try {
      const res = await authFetch("/api/productos");
      if (res.ok) {
        const data = await res.json();
        setProductos(data);
      }
    } catch {
      console.error("Error al obtener productos");
    }
  };

  const fetchClientes = async () => {
    try {
      const res = await authFetch("/api/clientes");
      if (res.ok) {
        const data = await res.json();
        setClientes(data);
      }
    } catch {
      console.error("Error al obtener clientes");
    }
  };

  const fetchVentas = async () => {
    try {
      const res = await authFetch("/api/ventas");
      if (res.ok) {
        const data = await res.json();
        setVentas(data);
      }
    } catch {
      console.error("Error al obtener ventas");
    }
  };

  useEffect(() => {
    if (!isAuthenticated || !authToken) return;
    let cancelled = false;

    const loadProductos = async () => {
      try {
        const res = await authFetch("/api/productos");
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (!cancelled) setProductos(data);
        }
      } catch {
        console.error("Error al obtener productos");
      }
    };

    const loadClientes = async () => {
      try {
        const res = await authFetch("/api/clientes");
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (!cancelled) setClientes(data);
        }
      } catch {
        console.error("Error al obtener clientes");
      }
    };

    const loadVentas = async () => {
      try {
        const res = await authFetch("/api/ventas");
        if (res.ok && !cancelled) {
          const data = await res.json();
          if (!cancelled) setVentas(data);
        }
      } catch {
        console.error("Error al obtener ventas");
      }
    };

    if (activeView === 'dashboard') {
      loadProductos();
      loadVentas();
    } else if (activeView === 'productos') {
      loadProductos();
    } else if (activeView === 'clientes') {
      loadClientes();
    } else if (activeView === 'ventas') {
      loadVentas();
    } else if (activeView === 'pos') {
      loadProductos();
      loadClientes();
    }

    return () => {
      cancelled = true;
    };
  }, [activeView, isAuthenticated, authToken, authFetch]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    const checkBackend = async () => {
      try {
        const response = await fetch(`${API_URL}/`);
        if (response.ok && !cancelled) {
          const data = await response.json();
          if (!cancelled) {
            setServerStatus(`[OK] Backend Local: ${data.mensaje}`);
            setIsServerOk(true);
          }
        } else if (!cancelled) {
          setServerStatus("[!] Problema configurando conexión.");
        }
      } catch {
        if (!cancelled) {
          setServerStatus("[!] Error. Asegúrate que Python (FastAPI) esté ejecutándose en 127.0.0.1:8000.");
        }
      }
    };

    checkBackend();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const response = await fetch(`${API_URL}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      });
      const data = await response.json();
      if (response.ok && data.success && data.token) {
        setAuthToken(data.token);
        setUserRole(data.rol);
        setRealName(data.nombre);
        setPassword('');
        setIsAuthenticated(true);
        // Si es cajero, lo mandamos directo a la caja (POS)
        if (data.rol === 'Cajero' || data.rol === 'Vendedor') {
          setActiveView('pos');
        }
      } else {
        setLoginError(data.mensaje || data.detail || "Error validando datos.");
      }
    } catch {
      setLoginError("Error de Conexión.");
    } finally {
      setIsLoggingIn(false);
    }
  };


  // Función Auxiliar para títulos
  const getPageTitle = () => {
    switch (activeView) {
      case 'dashboard': return 'Panel Principal';
      case 'ventas': return 'Registro Maestro de Ventas';
      case 'pos': return 'Caja / Punto de Venta Dinámico';
      case 'productos': return 'Inventario y Catálogo de Productos';
      case 'clientes': return 'Directorio de Clientes';
      default: return 'Módulo General';
    }
  }

  // --- COMPONENTES DE VISTAS (EN LISTA Y TABLAS CLÁSICAS) ---

  const handleBackup = async () => {
    try {
      const response = await authFetch("/api/backup");
      if (response.ok) {
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;

        let filename = "eliosys_backup.sql";
        const contentDisposition = response.headers.get('content-disposition');
        if (contentDisposition && contentDisposition.includes('filename=')) {
          filename = contentDisposition.split('filename=')[1].replace(/"/g, '').trim();
        }

        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
      } else if (response.status !== 401) {
        const data = await response.json().catch(() => ({}));
        alert(`Error al generar backup: ${data.detail || data.mensaje || "Error desconocido"}`);
      }
    } catch {
      alert("Error de conexión al servidor al solicitar el backup.");
    }
  };

  const renderDashboard = () => {
    const totalVentasMonto = ventas.reduce((sum, v) => sum + Number(v.total || 0), 0);

    return (
      <div>
        <h1>RESUMEN DE LAS OPERACIONES</h1>
        <div className={`status-card ${isServerOk ? 'success' : 'error'}`}>
          {serverStatus}
        </div>
        <div className="stats-grid">
          <div className="stat-card">
            <h4><i className="fa fa-money"></i> VENTAS REGISTRADAS</h4>
            <p className="stat-value">S/ {totalVentasMonto.toFixed(2)}</p>
            <small>{ventas.length} {ventas.length === 1 ? 'comprobante' : 'comprobantes'}</small>
          </div>
          <div className="stat-card">
            <h4><i className="fa fa-archive"></i> TOTAL PRODUCTOS</h4>
            <p className="stat-value">{productos.length} Reg.</p>
          </div>
        </div>

        <div style={{ marginTop: '30px', padding: '20px', background: '#D4D0C8', border: '2px solid', borderTopColor: '#fff', borderLeftColor: '#fff', borderRightColor: '#404040', borderBottomColor: '#404040' }}>
          <h3><i className="fa fa-database"></i> Seguridad y auditoria de los datos</h3>
          <p>Módulo de copias de seguridad de la base de datos (copia a local).</p>
          <button
            className="btn-classic"
            onClick={handleBackup}
            style={{ padding: '15px 30px', fontSize: '16px', background: '#0055a5', color: 'white', fontWeight: 'bold', marginTop: '10px' }}
          >
            <i className="fa fa-download"></i> Generar Copia de Seguridad (.sql)
          </button>
        </div>
      </div>
    );
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    try {
      const path = editingProductId
        ? `/api/productos/${editingProductId}`
        : "/api/productos";

      const method = editingProductId ? "PUT" : "POST";

      const res = await authFetch(path, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigo: newProduct.codigo,
          nombre: newProduct.nombre,
          precio_venta: parseFloat(newProduct.precio_venta),
          stock: parseInt(newProduct.stock, 10),
          estado: true
        })
      });
      if (res.ok) {
        setShowProductModal(false);
        setEditingProductId(null);
        setNewProduct({ codigo: '', nombre: '', precio_venta: '', stock: '' });
        fetchProductos();
      } else if (res.status !== 401) {
        const data = await res.json().catch(() => ({}));
        alert(`Error al guardar producto: ${data.detail || "Datos inválidos"}`);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const openEditProduct = (p) => {
    setNewProduct({
      codigo: p.codigo || '',
      nombre: p.nombre,
      precio_venta: p.precio_venta,
      stock: p.stock
    });
    setEditingProductId(p.id_producto);
    setShowProductModal(true);
  };

  const handleDeleteProduct = async (id) => {
    if (window.confirm("¿Estás seguro de eliminar este producto? (Se ocultará lógicamente)")) {
      try {
        const res = await authFetch(`/api/productos/${id}`, {
          method: "DELETE"
        });
        if (res.ok) {
          fetchProductos();
        } else if (res.status !== 401) {
          const data = await res.json().catch(() => ({}));
          alert(`Error al eliminar el producto: ${data.detail || "No autorizado"}`);
        }
      } catch (e) {
        console.error(e);
      }
    }
  };

  const renderProducts = () => (
    <div>
      <h1>Listado General de Existencias (Stock)</h1>
      <div className="toolbar">
        <button className="btn-classic" onClick={() => { setEditingProductId(null); setNewProduct({ codigo: '', nombre: '', precio_venta: '', stock: '' }); setShowProductModal(true); }}><i className="fa fa-plus"></i> Nuevo Artículo</button>
        <button className="btn-classic" onClick={fetchProductos}><i className="fa fa-refresh"></i> Refrescar</button>
        <div style={{ marginLeft: 'auto' }}>
          <input
            type="text"
            placeholder="Código o Nombre de Producto..."
            value={searchProduct}
            onChange={(e) => setSearchProduct(e.target.value)}
          />
          <button className="btn-classic" style={{ marginTop: 0, marginLeft: 5 }} onClick={() => { }}><i className="fa fa-search"></i> Buscar</button>
        </div>
      </div>

      {showProductModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>{editingProductId ? 'Modificar Artículo' : 'Registrar Nuevo Artículo'}</h3>
              <button className="close-btn" onClick={() => setShowProductModal(false)}>×</button>
            </div>
            <form onSubmit={handleSaveProduct} className="modal-body">
              <div className="form-group">
                <label>Código:</label>
                <input required type="text" value={newProduct.codigo} onChange={(e) => setNewProduct({ ...newProduct, codigo: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Nombre / Descripción:</label>
                <input required type="text" value={newProduct.nombre} onChange={(e) => setNewProduct({ ...newProduct, nombre: e.target.value })} />
              </div>
              <div className="form-row" style={{ display: 'flex', gap: '10px' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Precio Unitario (S/):</label>
                  <input required type="number" step="0.01" value={newProduct.precio_venta} onChange={(e) => setNewProduct({ ...newProduct, precio_venta: e.target.value })} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Stock Inicial:</label>
                  <input required type="number" value={newProduct.stock} onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer" style={{ marginTop: '15px', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-classic" onClick={() => setShowProductModal(false)}>Cancelar</button>
                <button type="submit" className="btn-classic" style={{ background: '#0055a5', color: 'white' }}>{editingProductId ? 'Actualizar Artículo' : 'Guardar Artículo'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="data-table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>CÓDIGO</th>
              <th>NOMBRE / DESCRIPCIÓN</th>
              <th>PRECIO VENTA</th>
              <th>STOCK DISPONIBLE</th>
              <th>ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {productos.filter(p =>
              p.nombre.toLowerCase().includes(searchProduct.toLowerCase()) ||
              (p.codigo && p.codigo.toLowerCase().includes(searchProduct.toLowerCase()))
            ).length === 0 ? (
              <tr><td colSpan="5" style={{ textAlign: 'center', padding: '20px' }}>No hay productos que coincidan con la búsqueda.</td></tr>
            ) : (
              productos.filter(p =>
                p.nombre.toLowerCase().includes(searchProduct.toLowerCase()) ||
                (p.codigo && p.codigo.toLowerCase().includes(searchProduct.toLowerCase()))
              ).map((p) => (
                <tr key={p.id_producto}>
                  <td>{p.id_producto}</td>
                  <td>{p.codigo || '-'}</td>
                  <td>{p.nombre}</td>
                  <td style={{ fontWeight: 'bold' }}>S/ {p.precio_venta}</td>
                  <td style={{ color: p.stock === 0 ? 'red' : 'inherit', fontWeight: p.stock === 0 ? 'bold' : 'normal' }}>
                    {p.stock === 0 ? 'AGOTADO' : `${p.stock} Und.`}
                  </td>
                  <td>
                    <button className="btn-classic" onClick={() => openEditProduct(p)} style={{ padding: '4px 8px', fontSize: '12px', marginRight: '5px' }}>
                      <i className="fa fa-pencil"></i> Editar
                    </button>
                    <button className="btn-classic" onClick={() => handleDeleteProduct(p.id_producto)} style={{ padding: '4px 8px', fontSize: '12px', background: '#d9534f', color: 'white' }}>
                      <i className="fa fa-trash"></i> Borrar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p style={{ marginTop: 10, fontSize: 11, color: '#333' }}>* Total de registros en BD: {productos.length}</p>
    </div>
  );

  const handleSaveClient = async (e) => {
    e.preventDefault();
    try {
      const path = editingClientId
        ? `/api/clientes/${editingClientId}`
        : "/api/clientes";

      const method = editingClientId ? "PUT" : "POST";

      const res = await authFetch(path, {
        method: method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: newClient.nombre,
          tipo_documento: newClient.tipo_documento,
          num_documento: newClient.num_documento,
          telefono: newClient.telefono,
          email: newClient.email,
          direccion: newClient.direccion,
          tipo_persona: 'Cliente'
        })
      });
      if (res.ok) {
        setShowClientModal(false);
        setEditingClientId(null);
        setNewClient({ nombre: '', tipo_documento: 'DNI', num_documento: '', telefono: '', email: '', direccion: '' });
        fetchClientes();
      } else if (res.status !== 401) {
        const data = await res.json().catch(() => ({}));
        alert(`Error al guardar cliente: ${data.detail || "Datos inválidos"}`);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const openEditClient = (c) => {
    setNewClient({
      nombre: c.nombre,
      tipo_documento: c.tipo_documento || 'DNI',
      num_documento: c.num_documento || '',
      telefono: c.telefono || '',
      email: c.email || '',
      direccion: c.direccion || ''
    });
    setEditingClientId(c.id_persona);
    setShowClientModal(true);
  };

  const handleDeleteClient = async (id) => {
    if (window.confirm("¿Estás seguro de eliminar este cliente?")) {
      try {
        const res = await authFetch(`/api/clientes/${id}`, {
          method: "DELETE"
        });
        if (res.ok) {
          fetchClientes();
        } else if (res.status !== 401) {
          const data = await res.json().catch(() => ({}));
          alert(`Error: ${data.detail || "No se pudo eliminar el cliente"}`);
        }
      } catch (e) {
        console.error(e);
      }
    }
  };

  const renderClients = () => (
    <div>
      <h1>Directorio de Clientes / Empresas</h1>
      <div className="toolbar">
        <button className="btn-classic" onClick={() => { setEditingClientId(null); setNewClient({ nombre: '', tipo_documento: 'DNI', num_documento: '', telefono: '', email: '', direccion: '' }); setShowClientModal(true); }}><i className="fa fa-navicon"></i> Nueva Ficha</button>
        <button className="btn-classic"><i className="fa fa-print"></i> Imprimir Listado</button>
        <button className="btn-classic" onClick={fetchClientes}><i className="fa fa-refresh"></i> Refrescar</button>
        <div style={{ marginLeft: 'auto' }}>
          <input
            type="text"
            placeholder="Buscar por Nombre o Doc..."
            value={searchClient}
            onChange={(e) => setSearchClient(e.target.value)}
          />
          <button className="btn-classic" style={{ marginTop: 0, marginLeft: 5 }} onClick={() => { }}><i className="fa fa-search"></i> Buscar</button>
        </div>
      </div>

      {showClientModal && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h3>{editingClientId ? 'Modificar Cliente' : 'Ficha de Nuevo Cliente'}</h3>
              <button className="close-btn" onClick={() => setShowClientModal(false)}>×</button>
            </div>
            <form onSubmit={handleSaveClient} className="modal-body">
              <div className="form-group">
                <label>Razón Social / Nombres:</label>
                <input required type="text" value={newClient.nombre} onChange={(e) => setNewClient({ ...newClient, nombre: e.target.value })} />
              </div>
              <div className="form-row" style={{ display: 'flex', gap: '10px' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Tipo Doc:</label>
                  <select value={newClient.tipo_documento} onChange={(e) => setNewClient({ ...newClient, tipo_documento: e.target.value })} style={{ padding: '4px', borderTop: '2px solid #404040', borderLeft: '2px solid #404040' }}>
                    <option value="DNI">DNI</option>
                    <option value="RUC">RUC</option>
                  </select>
                </div>
                <div className="form-group" style={{ flex: 2 }}>
                  <label>Número Documento:</label>
                  <input type="text" value={newClient.num_documento} onChange={(e) => setNewClient({ ...newClient, num_documento: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label>Dirección:</label>
                <input type="text" value={newClient.direccion} onChange={(e) => setNewClient({ ...newClient, direccion: e.target.value })} />
              </div>
              <div className="form-row" style={{ display: 'flex', gap: '10px' }}>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Teléfono:</label>
                  <input type="text" value={newClient.telefono} onChange={(e) => setNewClient({ ...newClient, telefono: e.target.value })} />
                </div>
                <div className="form-group" style={{ flex: 1 }}>
                  <label>Email:</label>
                  <input type="email" value={newClient.email} onChange={(e) => setNewClient({ ...newClient, email: e.target.value })} />
                </div>
              </div>
              <div className="modal-footer" style={{ marginTop: '15px', display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-classic" onClick={() => setShowClientModal(false)}>Cancelar</button>
                <button type="submit" className="btn-classic" style={{ background: '#0055a5', color: 'white' }}>{editingClientId ? 'Actualizar Ficha' : 'Guardar Ficha'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="data-table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>TIPO</th>
              <th>RUC/DNI</th>
              <th>RAZÓN SOCIAL / NOMBRES</th>
              <th>TELÉFONO</th>
              <th>CORREO ELECTRÓNICO</th>
              <th>ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {clientes.filter(c =>
              c.nombre.toLowerCase().includes(searchClient.toLowerCase()) ||
              (c.num_documento && c.num_documento.includes(searchClient))
            ).length === 0 ? (
              <tr><td colSpan="6" style={{ textAlign: 'center', padding: '20px' }}>No hay clientes que coincidan con la búsqueda.</td></tr>
            ) : (
              clientes.filter(c =>
                c.nombre.toLowerCase().includes(searchClient.toLowerCase()) ||
                (c.num_documento && c.num_documento.includes(searchClient))
              ).map(c => (
                <tr key={c.id_persona}>
                  <td>{c.id_persona}</td>
                  <td>{c.tipo_documento}</td>
                  <td>{c.num_documento}</td>
                  <td style={{ fontWeight: 'bold' }}>{c.nombre}</td>
                  <td>{c.telefono}</td>
                  <td>{c.email}</td>
                  <td>
                    <button className="btn-classic" onClick={() => openEditClient(c)} style={{ padding: '4px 8px', fontSize: '12px', marginRight: '5px' }}>
                      <i className="fa fa-pencil"></i> Editar
                    </button>
                    <button className="btn-classic" onClick={() => handleDeleteClient(c.id_persona)} style={{ padding: '4px 8px', fontSize: '12px', background: '#d9534f', color: 'white' }}>
                      <i className="fa fa-trash"></i> Borrar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p style={{ marginTop: 10, fontSize: 11, color: '#333' }}>* Total de registros en BD: {clientes.length}</p>
    </div>
  );

  const handlePrint = async (id_venta) => {
    try {
      const res = await authFetch(`/api/ventas/${id_venta}`);
      if (res.ok) {
        const data = await res.json();

        const printWindow = window.open('', '_blank');
        if (!printWindow) {
          alert("El navegador bloqueó la ventana de impresión. Permite ventanas emergentes e intenta nuevamente.");
          return;
        }
        printWindow.opener = null;

        const safeNumComprobante = escapeHtml(data.num_comprobante);
        const safeTipoComprobante = escapeHtml(data.tipo_comprobante);
        const safeFecha = escapeHtml(data.fecha);
        const safeFechaSolo = escapeHtml((data.fecha || '').split(' ')[0]);
        const safeClienteNombre = escapeHtml(data.cliente_nombre);
        const safeClienteDocumento = escapeHtml(data.cliente_documento);
        const safeClienteDireccion = escapeHtml(data.cliente_direccion);
        const safeCajero = escapeHtml(data.cajero);
        const safeTotal = Number(data.total || 0);

        let html = '';

        if (data.tipo_comprobante === 'Factura') {
          const subtotal = safeTotal / 1.18;
          const igv = safeTotal - subtotal;

          let detalleHtml = '';
          data.detalles.forEach(d => {
            const safeCant = escapeHtml(d.cantidad);
            const safeProducto = escapeHtml(d.producto);
            const safePrecio = Number(d.precio_unitario || 0).toFixed(2);
            const safeSubtotal = Number(d.subtotal || 0).toFixed(2);
            detalleHtml += `
              <tr>
                <td style="text-align:center">${safeCant}</td>
                <td style="text-align:center">NIU</td>
                <td>${safeProducto}</td>
                <td style="text-align:right">S/ ${safePrecio}</td>
                <td style="text-align:right">S/ ${safeSubtotal}</td>
              </tr>
            `;
          });

          html = `
            <html>
              <head>
                <title>Factura ${safeNumComprobante}</title>
                <style>
                  body { font-family: Arial, sans-serif; font-size: 14px; margin: 0; padding: 40px; color: #000; }
                  .a4-container { width: 100%; max-width: 800px; margin: 0 auto; }
                  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px; }
                  .company-info { width: 60%; }
                  .company-info h1 { margin: 0; font-size: 24px; color: #0055a5; }
                  .company-info p { margin: 4px 0; font-size: 13px; }
                  .invoice-box { width: 35%; border: 2px solid #000; text-align: center; padding: 15px 0; border-radius: 8px; }
                  .invoice-box h2 { margin: 0; font-size: 18px; }
                  .client-info { border: 1px solid #000; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
                  .client-info table { width: 100%; font-size: 13px; }
                  .client-info td { padding: 4px; }
                  .details-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; border: 1px solid #000; }
                  .details-table th, .details-table td { border: 1px solid #000; padding: 8px; font-size: 13px; }
                  .details-table th { background-color: #f0f0f0; text-align: center; }
                  .totals-container { display: flex; justify-content: flex-end; }
                  .totals-table { width: 300px; border-collapse: collapse; border: 1px solid #000; }
                  .totals-table th, .totals-table td { border: 1px solid #000; padding: 8px; font-size: 13px; text-align: right; }
                  .totals-table th { background-color: #f0f0f0; text-align: left; }
                  .footer { text-align: center; margin-top: 40px; font-size: 12px; font-style: italic; }
                  @media print {
                    @page { margin: 1cm; size: A4; }
                    body { padding: 0; }
                  }
                </style>
              </head>
              <body>
                <div class="a4-container">
                  <div class="header">
                    <div class="company-info">
                      <h1>ELIOSYS S.A.C.</h1>
                      <p><strong>Dirección:</strong> Av. Principal 123, Arequipa, Perú</p>
                      <p><strong>Teléfono:</strong> (054) 123-4567</p>
                      <p><strong>Email:</strong> ventas@eliosys.com</p>
                    </div>
                    <div class="invoice-box">
                      <h2>R.U.C. 20123456789</h2>
                      <h2>FACTURA ELECTRÓNICA</h2>
                      <h2>${safeNumComprobante}</h2>
                    </div>
                  </div>
                  
                  <div class="client-info">
                    <table>
                      <tr>
                        <td width="15%"><strong>Señor(es):</strong></td>
                        <td width="55%">${safeClienteNombre}</td>
                        <td width="15%"><strong>Fecha Emisión:</strong></td>
                        <td width="15%">${safeFechaSolo}</td>
                      </tr>
                      <tr>
                        <td><strong>RUC/DNI:</strong></td>
                        <td>${safeClienteDocumento}</td>
                        <td><strong>Moneda:</strong></td>
                        <td>Soles (PEN)</td>
                      </tr>
                      <tr>
                        <td><strong>Dirección:</strong></td>
                        <td colspan="3">${safeClienteDireccion}</td>
                      </tr>
                    </table>
                  </div>

                  <table class="details-table">
                    <thead>
                      <tr>
                        <th width="10%">CANT.</th>
                        <th width="10%">U.M.</th>
                        <th width="50%">DESCRIPCIÓN</th>
                        <th width="15%">P. UNITARIO</th>
                        <th width="15%">IMPORTE</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${detalleHtml}
                    </tbody>
                  </table>

                  <div class="totals-container">
                    <table class="totals-table">
                      <tr>
                        <th>Sub Total Ventas:</th>
                        <td>S/ ${subtotal.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <th>IGV (18%):</th>
                        <td>S/ ${igv.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <th>Importe Total:</th>
                        <td><strong>S/ ${safeTotal.toFixed(2)}</strong></td>
                      </tr>
                    </table>
                  </div>

                  <div class="footer">
                    <p>Representación impresa de la Factura Electrónica. Puede ser consultada en www.eliosys.com/cpe</p>
                  </div>
                </div>
                <script>
                  window.onload = function() { window.print(); window.onafterprint = function() { window.close(); } }
                </script>
              </body>
            </html>
          `;
        } else {
          // Boleta layout (Ticket)
          let detalleHtml = '';
          data.detalles.forEach(d => {
            const safeCant = escapeHtml(d.cantidad);
            const safeProducto = escapeHtml(d.producto);
            const safePrecio = Number(d.precio_unitario || 0).toFixed(2);
            const safeSubtotal = Number(d.subtotal || 0).toFixed(2);
            detalleHtml += `
              <tr>
                <td>${safeCant}</td>
                <td>${safeProducto}</td>
                <td>S/ ${safePrecio}</td>
                <td>S/ ${safeSubtotal}</td>
              </tr>
            `;
          });

          html = `
            <html>
              <head>
                <title>Comprobante ${safeNumComprobante}</title>
                <style>
                  body { font-family: 'Courier New', Courier, monospace; font-size: 14px; margin: 0; padding: 20px; color: #000; }
                  .ticket { width: 300px; margin: 0 auto; }
                  .header { text-align: center; margin-bottom: 20px; }
                  .header h2 { margin: 0; font-size: 18px; }
                  .header p { margin: 2px 0; }
                  .divider { border-top: 1px dashed #000; margin: 10px 0; }
                  .info p { margin: 4px 0; }
                  table { width: 100%; border-collapse: collapse; margin: 10px 0; }
                  th, td { text-align: left; padding: 4px 0; font-size: 12px; }
                  th { border-bottom: 1px dashed #000; }
                  .totals { text-align: right; margin-top: 10px; }
                  .totals p { margin: 4px 0; font-weight: bold; font-size: 16px; }
                  .footer { text-align: center; margin-top: 20px; font-size: 12px; }
                  @media print {
                    body { padding: 0; }
                    @page { margin: 0; }
                  }
                </style>
              </head>
              <body>
                <div class="ticket">
                  <div class="header">
                    <h2>ELIOSYS S.A.C.</h2>
                    <p>RUC: 20123456789</p>
                    <p>Av. Principal 123</p>
                    <div class="divider"></div>
                    <p><b>${escapeHtml((data.tipo_comprobante || '').toUpperCase())} ELECTRÓNICA</b></p>
                    <p><b>${safeNumComprobante}</b></p>
                  </div>
                  
                  <div class="info">
                    <p><b>Fecha:</b> ${safeFecha}</p>
                    <p><b>Cliente:</b> ${safeClienteNombre}</p>
                    <p><b>Doc:</b> ${safeClienteDocumento}</p>
                    <p><b>Cajero:</b> ${safeCajero}</p>
                  </div>

                  <div class="divider"></div>

                  <table>
                    <thead>
                      <tr>
                        <th>Cant</th>
                        <th>Desc</th>
                        <th>P.U.</th>
                        <th>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${detalleHtml}
                    </tbody>
                  </table>

                  <div class="divider"></div>

                  <div class="totals">
                    <p>TOTAL: S/ ${safeTotal.toFixed(2)}</p>
                  </div>

                  <div class="footer">
                    <p>¡Gracias por su compra!</p>
                    <p>Representación impresa de la ${safeTipoComprobante}</p>
                  </div>
                </div>
                <script>
                  window.onload = function() { window.print(); window.onafterprint = function() { window.close(); } }
                </script>
              </body>
            </html>
          `;
        }

        printWindow.document.write(html);
        printWindow.document.close();
      } else if (res.status !== 401) {
        const data = await res.json().catch(() => ({}));
        alert(`Error al obtener los detalles de la venta: ${data.detail || "No autorizado"}`);
      }
    } catch {
      alert("Error de conexión al servidor");
    }
  };

  const renderSales = () => (
    <div>
      <h1>Histórico del Registro de Ventas</h1>
      <div className="toolbar">
        <button className="btn-classic" onClick={() => setActiveView('pos')}><i className="fa fa-cart-plus"></i> Ingresar Nueva Venta</button>
        <button className="btn-classic" onClick={fetchVentas}><i className="fa fa-refresh"></i> Refrescar</button>
        <div style={{ marginLeft: 'auto' }}>
          <input
            type="text"
            placeholder="Buscar por Doc, Cliente o Cajero..."
            value={searchSale}
            onChange={(e) => setSearchSale(e.target.value)}
          />
          <button className="btn-classic" style={{ marginTop: 0, marginLeft: 5 }} onClick={() => { }}><i className="fa fa-search"></i> Buscar</button>
        </div>
      </div>
      <div className="data-table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>CÓDIGO DOC.</th>
              <th>FECHA Y HORA</th>
              <th>EMITIDO A (CLIENTE)</th>
              <th>CAJERO</th>
              <th>TOTAL</th>
              <th>ESTADO</th>
              <th>ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            {ventas.filter(v =>
              v.num_comprobante.toLowerCase().includes(searchSale.toLowerCase()) ||
              v.cliente.toLowerCase().includes(searchSale.toLowerCase()) ||
              v.cajero.toLowerCase().includes(searchSale.toLowerCase())
            ).length === 0 ? (
              <tr><td colSpan="7" style={{ textAlign: 'center', padding: '20px' }}>No hay ventas que coincidan con la búsqueda.</td></tr>
            ) : (
              ventas.filter(v =>
                v.num_comprobante.toLowerCase().includes(searchSale.toLowerCase()) ||
                v.cliente.toLowerCase().includes(searchSale.toLowerCase()) ||
                v.cajero.toLowerCase().includes(searchSale.toLowerCase())
              ).map(v => (
                <tr key={v.id_venta}>
                  <td>{v.num_comprobante}</td>
                  <td>{v.fecha}</td>
                  <td style={{ fontWeight: 'bold' }}>{v.cliente}</td>
                  <td>{v.cajero}</td>
                  <td style={{ fontWeight: 'bold', color: 'green' }}>S/ {v.total.toFixed(2)}</td>
                  <td>{v.estado}</td>
                  <td>
                    <button className="btn-classic" onClick={() => handlePrint(v.id_venta)} style={{ padding: '4px 8px', fontSize: '12px' }}>
                      <i className="fa fa-print"></i> Exportar
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p style={{ marginTop: 10, fontSize: 11, color: '#333' }}>* Total de registros en BD: {ventas.length}</p>
    </div>
  );

  const addToCart = () => {
    if (!posProduct) return;
    const prod = productos.find(p => p.id_producto === parseInt(posProduct));
    if (!prod) return;

    const existing = cart.find(item => item.id_producto === prod.id_producto);
    if (existing) {
      setCart(cart.map(item => item.id_producto === prod.id_producto ? { ...item, cantidad: item.cantidad + parseInt(posQuantity) } : item));
    } else {
      setCart([...cart, { ...prod, cantidad: parseInt(posQuantity) }]);
    }
    setPosQuantity(1);
    setPosProduct('');
  };

  const removeFromCart = (id) => {
    setCart(cart.filter(item => item.id_producto !== id));
  };

  const cartTotal = cart.reduce((sum, item) => sum + (parseFloat(item.precio_venta) * item.cantidad), 0);

  const handleCheckout = async () => {
    if (!posClient) return alert("Por favor seleccione un cliente.");
    if (cart.length === 0) return alert("El carrito está vacío.");

    try {
      const payload = {
        id_cliente: parseInt(posClient, 10),
        tipo_comprobante: posTipoComprobante,
        detalles: cart.map(item => ({
          id_producto: item.id_producto,
          cantidad: parseInt(item.cantidad, 10)
        }))
      };

      const res = await authFetch("/api/ventas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        alert(`Venta registrada con éxito. Nro Venta: ${data.num_comprobante || data.id_venta}\nTotal Pagado: S/ ${Number(data.total).toFixed(2)}`);
        setCart([]);
        setPosClient('');
        fetchProductos(); // Refrescar stock en tiempo real

        // Imprimir automáticamente la venta generada
        handlePrint(data.id_venta);
      } else if (res.status !== 401) {
        alert(`Error: ${data.detail || data.mensaje || "No se pudo procesar la venta"}`);
      }
    } catch {
      alert("Error de conexión al servidor.");
    }
  };

  const renderPos = () => (
    <div>
      <h1>Caja / Punto de Venta Dinámico</h1>
      <div style={{ display: 'flex', gap: '20px', marginTop: '15px' }}>

        {/* Lado Izquierdo: Buscador y Carrito */}
        <div style={{ flex: 2, background: '#D4D0C8', padding: '15px', border: '2px solid', borderTopColor: '#fff', borderLeftColor: '#fff', borderRightColor: '#404040', borderBottomColor: '#404040' }}>

          <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label style={{ fontWeight: 'bold' }}>Tipo Comprobante:</label>
              <select value={posTipoComprobante} onChange={(e) => setPosTipoComprobante(e.target.value)} style={{ padding: '6px', width: '100%', borderTop: '2px solid #404040', borderLeft: '2px solid #404040' }}>
                <option value="Boleta">Boleta (Ticket)</option>
                <option value="Factura">Factura (A4)</option>
              </select>
            </div>

            <div className="form-group" style={{ flex: 2 }}>
              <label style={{ fontWeight: 'bold' }}>Cliente a Facturar:</label>
              <select value={posClient} onChange={(e) => setPosClient(e.target.value)} style={{ padding: '6px', width: '100%', borderTop: '2px solid #404040', borderLeft: '2px solid #404040' }}>
                <option value="">-- Seleccione un Cliente --</option>
                {clientes.map(c => (
                  <option key={c.id_persona} value={c.id_persona}>{c.nombre} (Doc: {c.num_documento})</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-end', marginBottom: '15px' }}>
            <div className="form-group" style={{ flex: 2 }}>
              <label>Buscar Producto:</label>
              <select value={posProduct} onChange={(e) => setPosProduct(e.target.value)} style={{ padding: '6px', width: '100%', borderTop: '2px solid #404040', borderLeft: '2px solid #404040' }}>
                <option value="">-- Seleccione Producto --</option>
                {productos.map(p => (
                  <option key={p.id_producto} value={p.id_producto} disabled={p.stock <= 0}>
                    {p.nombre} - S/ {p.precio_venta} (Stock: {p.stock})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label>Cantidad:</label>
              <input type="number" min="1" value={posQuantity} onChange={(e) => setPosQuantity(e.target.value)} style={{ width: '100%' }} />
            </div>
            <button className="btn-classic" onClick={addToCart} style={{ height: '35px', padding: '0 15px' }}><i className="fa fa-plus"></i> Añadir</button>
          </div>

          <div className="data-table-container" style={{ minHeight: '200px' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>CÓDIGO</th>
                  <th>DESCRIPCIÓN</th>
                  <th>CANT</th>
                  <th>P. UNIT.</th>
                  <th>SUBTOTAL</th>
                  <th>X</th>
                </tr>
              </thead>
              <tbody>
                {cart.length === 0 ? (
                  <tr><td colSpan="6" style={{ textAlign: 'center', padding: '20px' }}>El carrito está vacío</td></tr>
                ) : (
                  cart.map(item => (
                    <tr key={item.id_producto}>
                      <td>{item.codigo || '-'}</td>
                      <td>{item.nombre}</td>
                      <td>{item.cantidad}</td>
                      <td>S/ {item.precio_venta}</td>
                      <td style={{ fontWeight: 'bold' }}>S/ {(item.precio_venta * item.cantidad).toFixed(2)}</td>
                      <td>
                        <button style={{ color: 'red', cursor: 'pointer', fontWeight: 'bold' }} onClick={() => removeFromCart(item.id_producto)}>X</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Lado Derecho: Totales y Cobro */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <div style={{ background: 'black', color: '#00ff00', padding: '20px', textAlign: 'right', border: '4px inset #808080' }}>
            <div style={{ fontSize: '14px', color: '#ccc' }}>TOTAL A PAGAR</div>
            <div style={{ fontSize: '36px', fontWeight: 'bold', fontFamily: 'monospace' }}>S/ {cartTotal.toFixed(2)}</div>
          </div>

          <button
            className="btn-classic"
            onClick={handleCheckout}
            style={{ padding: '20px', fontSize: '18px', background: '#0055a5', color: 'white', fontWeight: 'bold' }}
          >
            <i className="fa fa-money"></i> PROCESAR COBRO
          </button>

          <button className="btn-classic" style={{ padding: '15px' }} onClick={() => setCart([])}>
            <i className="fa fa-trash"></i> Cancelar / Vaciar
          </button>
        </div>

      </div>
    </div>
  );

  // Pantalla de No Autorizado si no he programado el código.
  if (!isAuthenticated) {
    return (
      <div className="login-screen">
        <div className="login-box">
          <div className="login-header"><i className="fa fa-key"></i> Acceso al Sistema Maestro</div>
          <div className="login-body">
            {loginError && <div className="login-error">[!] {loginError}</div>}
            <div className="form-group">
              <label>Usuario Operador:</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Clave de Acceso:</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button className="btn-classic" onClick={handleLogin} disabled={isLoggingIn}>
              <i className="fa fa-sign-in"></i> {isLoggingIn ? "Procesando..." : "Acceder al Entorno"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2><i className="fa fa-desktop"></i> ELIOSYS</h2>
        </div>
        <nav className="sidebar-nav">
          {userRole === 'Administrador' && (
            <a className={activeView === 'dashboard' ? 'active' : ''} onClick={() => setActiveView('dashboard')}>
              <i className="fa fa-tachometer"></i> Panel Principal
            </a>
          )}

          <a className={activeView === 'pos' ? 'active' : ''} onClick={() => setActiveView('pos')}>
            <i className="fa fa-shopping-cart"></i> Ingreso a Caja (POS)
          </a>
          <a className={activeView === 'ventas' ? 'active' : ''} onClick={() => setActiveView('ventas')}>
            <i className="fa fa-book"></i> Ver Registros Ventas
          </a>

          {userRole === 'Administrador' && (
            <>
              <a className={activeView === 'productos' ? 'active' : ''} onClick={() => setActiveView('productos')}>
                <i className="fa fa-cubes"></i> Catálogo de Inventario
              </a>
              <a className={activeView === 'clientes' ? 'active' : ''} onClick={() => setActiveView('clientes')}>
                <i className="fa fa-users"></i> Fichero Clientes
              </a>
            </>
          )}
        </nav>
      </aside>

      <main className="main-content">
        <header className="top-header">
          <h3>{getPageTitle()}</h3>
          <div className="user-info" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span>
              <i className="fa fa-user"></i> {realName} <span style={{ fontSize: '0.85em', color: '#d1e8ff', marginLeft: 5 }}>| {userRole}</span>
            </span>
            <button
              className="btn-classic"
              onClick={() => handleLogout()}
              style={{ padding: '4px 10px', fontSize: '12px', marginTop: 0 }}
            >
              <i className="fa fa-sign-out"></i> Cerrar Sesión
            </button>
          </div>
        </header>

        <section className="content-area">
          {activeView === 'dashboard' && renderDashboard()}
          {activeView === 'productos' && renderProducts()}
          {activeView === 'clientes' && renderClients()}
          {activeView === 'ventas' && renderSales()}
          {activeView === 'pos' && renderPos()}
        </section>
      </main>
    </div>
  )
}

export default App
