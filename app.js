// ================================================
// SISTEMA DE FACTURACIÓN - NEGOCIO DEL MONO
// Lógica JavaScript completa
// SIN dependencias externas para Supabase
// ================================================

// ========== CONFIGURACIÓN SUPABASE ==========
const SUPABASE_URL = 'https://ppzlahmhthujiafildlx.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBwemxhaG1odGh1amlhZmlsZGx4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzEzMDE3MTksImV4cCI6MjA4Njg3NzcxOX0.ro-bZbxOHT1GfYkDU91ochoMEVQMBgYzEUJ2CBQxkdk';
const API = SUPABASE_URL + '/rest/v1';
const HEADERS = {
    'apikey': SUPABASE_KEY,
    'Authorization': 'Bearer ' + SUPABASE_KEY,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
};

// ========== CLIENTE REST SIMPLE PARA SUPABASE ==========
// Esto reemplaza la librería de Supabase y usa fetch directamente

async function dbSelect(tabla, select = '*', filtros = '', orden = '') {
    let url = `${API}/${tabla}?select=${encodeURIComponent(select)}`;
    if (filtros) url += '&' + filtros;
    if (orden) url += '&order=' + orden;

    const resp = await fetch(url, { headers: HEADERS });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({ message: resp.statusText }));
        throw new Error(err.message || err.details || 'Error en consulta');
    }
    return await resp.json();
}

async function dbSelectOne(tabla, select = '*', filtros = '') {
    let url = `${API}/${tabla}?select=${encodeURIComponent(select)}&${filtros}`;
    const resp = await fetch(url, {
        headers: { ...HEADERS, 'Accept': 'application/vnd.pgrst.object+json' }
    });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({ message: resp.statusText }));
        return null;
    }
    return await resp.json();
}

async function dbInsert(tabla, datos, retornar = false) {
    const url = `${API}/${tabla}`;
    const h = { ...HEADERS };
    if (retornar) {
        h['Prefer'] = 'return=representation';
    } else {
        h['Prefer'] = 'return=minimal';
    }
    const resp = await fetch(url, {
        method: 'POST',
        headers: h,
        body: JSON.stringify(datos)
    });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({ message: resp.statusText }));
        throw new Error(err.message || err.details || 'Error al insertar');
    }
    if (retornar) {
        const data = await resp.json();
        return Array.isArray(data) ? data : [data];
    }
    return null;
}

async function dbUpdate(tabla, datos, filtros) {
    const url = `${API}/${tabla}?${filtros}`;
    const resp = await fetch(url, {
        method: 'PATCH',
        headers: HEADERS,
        body: JSON.stringify(datos)
    });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({ message: resp.statusText }));
        throw new Error(err.message || err.details || 'Error al actualizar');
    }
    return true;
}

async function dbDelete(tabla, filtros) {
    const url = `${API}/${tabla}?${filtros}`;
    const resp = await fetch(url, {
        method: 'DELETE',
        headers: HEADERS
    });
    if (!resp.ok) {
        const err = await resp.json().catch(() => ({ message: resp.statusText }));
        throw new Error(err.message || err.details || 'Error al eliminar');
    }
    return true;
}

// ========== ESTADO GLOBAL ==========
let usuarioActual = null;
let productosCache = [];
let categoriasCache = [];
let carritoItems = [];
let fuseProductos = null;

// ========== INICIALIZACIÓN ==========
document.addEventListener('DOMContentLoaded', () => {
    // Verificar si hay sesión guardada
    const sesion = localStorage.getItem('usuario_mono');
    if (sesion) {
        usuarioActual = JSON.parse(sesion);
        mostrarApp();
    }

    // Enter en login
    document.getElementById('login-clave').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') iniciarSesion();
    });
    document.getElementById('login-usuario').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') document.getElementById('login-clave').focus();
    });
});

// ========== AUTENTICACIÓN ==========
async function iniciarSesion() {
    const usuario = document.getElementById('login-usuario').value.trim();
    const clave = document.getElementById('login-clave').value.trim();
    const errorEl = document.getElementById('login-error');

    if (!usuario || !clave) {
        errorEl.textContent = 'Por favor completa todos los campos';
        errorEl.style.display = 'block';
        return;
    }

    errorEl.style.display = 'none';
    document.getElementById('btn-login').textContent = 'Entrando...';
    document.getElementById('btn-login').disabled = true;

    try {
        console.log('Intentando login con usuario:', usuario);
        const data = await dbSelectOne(
            'usuarios',
            '*',
            `usuario=eq.${encodeURIComponent(usuario)}&clave=eq.${encodeURIComponent(clave)}`
        );

        console.log('Respuesta login:', data);

        if (!data) {
            errorEl.textContent = 'Usuario o contraseña incorrectos';
            errorEl.style.display = 'block';
            return;
        }

        usuarioActual = data;
        localStorage.setItem('usuario_mono', JSON.stringify(data));
        mostrarApp();

    } catch (err) {
        errorEl.textContent = 'Error de conexión: ' + err.message;
        errorEl.style.display = 'block';
        console.error('Error login:', err);
    } finally {
        document.getElementById('btn-login').textContent = 'Entrar';
        document.getElementById('btn-login').disabled = false;
    }
}

function cerrarSesion() {
    usuarioActual = null;
    localStorage.removeItem('usuario_mono');
    document.getElementById('app-container').style.display = 'none';
    document.getElementById('vista-login').classList.add('activa');
    document.getElementById('login-usuario').value = '';
    document.getElementById('login-clave').value = '';
}

async function mostrarApp() {
    document.getElementById('vista-login').classList.remove('activa');
    document.getElementById('app-container').style.display = 'block';
    document.getElementById('header-usuario').textContent = `👤 ${usuarioActual.nombre} (${usuarioActual.rol})`;

    // Cargar datos iniciales
    await cargarCategorias();
    await cargarProductos();
    await cargarDashboard();
    await cargarHistorial('hoy');
}

// ========== NAVEGACIÓN ==========
function cambiarVista(vista, btnEl) {
    // Ocultar todas las vistas
    document.querySelectorAll('.vista-app').forEach(v => v.classList.remove('activa'));
    // Mostrar la vista seleccionada
    document.getElementById(`vista-${vista}`).classList.add('activa');

    // Actualizar navegación
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('activo'));
    if (btnEl) btnEl.classList.add('activo');

    // Acciones al cambiar de vista
    if (vista === 'dashboard') cargarDashboard();
    if (vista === 'inventario') renderizarInventario();
    if (vista === 'historial') cargarHistorial('hoy');
    if (vista === 'venta') {
        document.getElementById('buscar-producto-venta').value = '';
        document.getElementById('buscar-producto-venta').focus();
    }
}

// ========== CATEGORÍAS ==========
async function cargarCategorias() {
    try {
        categoriasCache = await dbSelect('categorias', '*', '', 'nombre.asc');

        // Llenar select en modal de producto
        const select = document.getElementById('producto-categoria');
        select.innerHTML = '<option value="">Sin categoría</option>';
        categoriasCache.forEach(cat => {
            select.innerHTML += `<option value="${cat.id}">${cat.nombre}</option>`;
        });

        // Llenar filtro de categorías en inventario
        const filtro = document.getElementById('filtro-categorias');
        filtro.innerHTML = '<button class="btn-cat activo" onclick="filtrarCategoria(null, this)">Todas</button>';
        categoriasCache.forEach(cat => {
            filtro.innerHTML += `<button class="btn-cat" onclick="filtrarCategoria(${cat.id}, this)">${cat.nombre}</button>`;
        });

    } catch (err) {
        console.error('Error cargando categorías:', err);
    }
}

// ========== PRODUCTOS ==========
async function cargarProductos() {
    try {
        productosCache = await dbSelect('productos', '*,categorias(nombre)', '', 'nombre.asc');

        // Configurar búsqueda inteligente
        if (typeof Fuse !== 'undefined') {
            fuseProductos = new Fuse(productosCache, {
                keys: [
                    { name: 'nombre', weight: 0.5 },
                    { name: 'referencia', weight: 0.3 },
                    { name: 'categorias.nombre', weight: 0.2 }
                ],
                threshold: 0.4,
                distance: 100,
                includeScore: true
            });
        }

        renderizarInventario();

    } catch (err) {
        console.error('Error cargando productos:', err);
    }
}

// Búsqueda simple (fallback si Fuse.js no carga)
function buscarSimple(termino) {
    const t = termino.toLowerCase();
    return productosCache.filter(p =>
        p.nombre.toLowerCase().includes(t) ||
        (p.referencia && p.referencia.toLowerCase().includes(t)) ||
        (p.categorias && p.categorias.nombre && p.categorias.nombre.toLowerCase().includes(t))
    );
}

function renderizarInventario(productos = null) {
    const lista = productos || productosCache;

    // Tabla desktop
    const tbody = document.getElementById('tbody-productos');
    tbody.innerHTML = '';

    // Cards móvil
    const cards = document.getElementById('cards-inventario');
    cards.innerHTML = '';

    if (lista.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:30px;color:#CBD5E0;">No hay productos</td></tr>';
        cards.innerHTML = '<p class="empty-msg">No hay productos</p>';
        return;
    }

    lista.forEach(p => {
        const categoriaNombre = p.categorias ? p.categorias.nombre : 'Sin categoría';
        const stockClass = p.unidad <= 0 ? 'stock-bajo' : p.unidad <= 5 ? 'stock-medio' : 'stock-ok';
        const stockText = p.unidad <= 0 ? `${p.unidad} ⛔` : p.unidad <= 5 ? `${p.unidad} ⚠️` : `${p.unidad}`;

        // Fila de tabla (desktop)
        tbody.innerHTML += `
            <tr>
                <td>
                    <strong>${p.nombre}</strong>
                    <br><small style="color:#A0AEC0">${categoriaNombre}</small>
                </td>
                <td>${p.referencia || '-'}</td>
                <td><strong>$${formatearNumero(p.valor)}</strong></td>
                <td><span class="stock-badge ${stockClass}">${stockText}</span></td>
                <td>
                    <div class="tabla-acciones">
                        <button class="btn-editar" onclick="editarProducto(${p.id})">✏️ Editar</button>
                        <button class="btn-eliminar" onclick="eliminarProducto(${p.id}, '${p.nombre.replace(/'/g, "\\'")}')">🗑️</button>
                    </div>
                </td>
            </tr>
        `;

        // Card (móvil)
        cards.innerHTML += `
            <div class="card-producto">
                <div class="card-top">
                    <div>
                        <div class="card-nombre">${p.nombre}</div>
                        <div class="card-ref">${p.referencia || 'Sin referencia'}</div>
                    </div>
                    <span class="card-categoria">${categoriaNombre}</span>
                </div>
                <div class="card-bottom">
                    <div class="card-precio">$${formatearNumero(p.valor)}</div>
                    <div class="card-stock">
                        <span class="stock-badge ${stockClass}">${stockText} uds</span>
                        <div class="card-acciones">
                            <button class="btn-editar" onclick="editarProducto(${p.id})">✏️</button>
                            <button class="btn-eliminar" onclick="eliminarProducto(${p.id}, '${p.nombre.replace(/'/g, "\\'")}')">🗑️</button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    });
}

// Búsqueda en inventario
function buscarProductoInventario(termino) {
    if (!termino || termino.trim() === '') {
        renderizarInventario();
        return;
    }
    let productos;
    if (fuseProductos) {
        const resultados = fuseProductos.search(termino);
        productos = resultados.map(r => r.item);
    } else {
        productos = buscarSimple(termino);
    }
    renderizarInventario(productos);
}

// Filtrar por categoría
let categoriaFiltro = null;
function filtrarCategoria(catId, btnEl) {
    categoriaFiltro = catId;
    document.querySelectorAll('.btn-cat').forEach(b => b.classList.remove('activo'));
    if (btnEl) btnEl.classList.add('activo');

    if (!catId) {
        renderizarInventario();
    } else {
        const filtrados = productosCache.filter(p => p.categoria_id === catId);
        renderizarInventario(filtrados);
    }
}

// Modal de producto
function abrirModalProducto() {
    document.getElementById('modal-titulo').textContent = '📦 Agregar Producto';
    document.getElementById('producto-id').value = '';
    document.getElementById('producto-nombre').value = '';
    document.getElementById('producto-referencia').value = '';
    document.getElementById('producto-valor').value = '';
    document.getElementById('producto-unidad').value = '';
    document.getElementById('producto-categoria').value = '';
    document.getElementById('modal-producto').style.display = 'flex';
}

function editarProducto(id) {
    const producto = productosCache.find(p => p.id === id);
    if (!producto) return;

    document.getElementById('modal-titulo').textContent = '✏️ Editar Producto';
    document.getElementById('producto-id').value = producto.id;
    document.getElementById('producto-nombre').value = producto.nombre;
    document.getElementById('producto-referencia').value = producto.referencia || '';
    document.getElementById('producto-valor').value = producto.valor;
    document.getElementById('producto-unidad').value = producto.unidad;
    document.getElementById('producto-categoria').value = producto.categoria_id || '';
    document.getElementById('modal-producto').style.display = 'flex';
}

function cerrarModalProducto() {
    document.getElementById('modal-producto').style.display = 'none';
}

async function guardarProducto() {
    const id = document.getElementById('producto-id').value;
    const nombre = document.getElementById('producto-nombre').value.trim();
    const referencia = document.getElementById('producto-referencia').value.trim();
    const valor = parseFloat(document.getElementById('producto-valor').value) || 0;
    const unidad = parseInt(document.getElementById('producto-unidad').value) || 0;
    const categoria_id = document.getElementById('producto-categoria').value || null;

    if (!nombre) {
        mostrarToast('El nombre es obligatorio', 'error');
        return;
    }
    if (valor <= 0) {
        mostrarToast('El valor debe ser mayor a 0', 'error');
        return;
    }

    const datos = { nombre, referencia, valor, unidad, categoria_id };

    try {
        if (id) {
            // Editar
            await dbUpdate('productos', datos, `id=eq.${id}`);
            mostrarToast('✅ Producto actualizado', 'success');
        } else {
            // Crear
            await dbInsert('productos', datos);
            mostrarToast('✅ Producto creado', 'success');
        }

        cerrarModalProducto();
        await cargarProductos();

    } catch (err) {
        mostrarToast('Error al guardar: ' + err.message, 'error');
        console.error('Error guardando producto:', err);
    }
}

async function eliminarProducto(id, nombre) {
    if (!confirm(`¿Estás seguro de eliminar "${nombre}"?\n\nEsta acción no se puede deshacer.`)) return;

    try {
        await dbDelete('productos', `id=eq.${id}`);
        mostrarToast('🗑️ Producto eliminado', 'success');
        await cargarProductos();

    } catch (err) {
        mostrarToast('Error al eliminar: ' + err.message, 'error');
        console.error('Error eliminando:', err);
    }
}

// ========== VENTAS / FACTURACIÓN ==========

// Búsqueda de productos para venta
function buscarProductoVenta(termino) {
    const container = document.getElementById('resultados-busqueda-venta');

    if (!termino || termino.trim() === '') {
        container.style.display = 'none';
        return;
    }

    let resultados;
    if (fuseProductos) {
        resultados = fuseProductos.search(termino).slice(0, 8).map(r => r.item);
    } else {
        resultados = buscarSimple(termino).slice(0, 8);
    }

    if (resultados.length === 0) {
        container.innerHTML = '<div class="search-result-item"><span style="color:#CBD5E0">No se encontraron productos</span></div>';
        container.style.display = 'block';
        return;
    }

    container.innerHTML = '';
    resultados.forEach(p => {
        const sinStock = p.unidad <= 0;
        const categoriaNombre = p.categorias ? p.categorias.nombre : '';

        container.innerHTML += `
            <div class="search-result-item ${sinStock ? 'result-sin-stock' : ''}" onclick="${sinStock ? '' : `agregarAlCarrito(${p.id})`}">
                <div class="result-info">
                    <div class="result-nombre">${p.nombre}</div>
                    <div class="result-ref">${p.referencia || ''} ${categoriaNombre ? '· ' + categoriaNombre : ''}</div>
                    <div class="result-stock">${sinStock ? '⛔ Sin stock' : `📦 ${p.unidad} disponibles`}</div>
                </div>
                <div class="result-precio">$${formatearNumero(p.valor)}</div>
            </div>
        `;
    });

    container.style.display = 'block';
}

// Cerrar resultados al hacer clic fuera
document.addEventListener('click', (e) => {
    const container = document.getElementById('resultados-busqueda-venta');
    const input = document.getElementById('buscar-producto-venta');
    if (container && !container.contains(e.target) && e.target !== input) {
        container.style.display = 'none';
    }
});

function agregarAlCarrito(productoId) {
    const producto = productosCache.find(p => p.id === productoId);
    if (!producto) return;

    const existente = carritoItems.find(item => item.producto_id === productoId);

    if (existente) {
        if (existente.cantidad >= producto.unidad) {
            mostrarToast(`⚠️ Solo hay ${producto.unidad} unidades disponibles`, 'error');
            return;
        }
        existente.cantidad++;
        existente.subtotal = existente.cantidad * existente.precio_unitario;
    } else {
        carritoItems.push({
            producto_id: productoId,
            nombre: producto.nombre,
            referencia: producto.referencia,
            precio_unitario: producto.valor,
            cantidad: 1,
            subtotal: producto.valor,
            stock_disponible: producto.unidad
        });
    }

    // Limpiar búsqueda
    document.getElementById('buscar-producto-venta').value = '';
    document.getElementById('resultados-busqueda-venta').style.display = 'none';

    renderizarCarrito();
    mostrarToast(`✅ ${producto.nombre} agregado`, 'success');
}

function renderizarCarrito() {
    const container = document.getElementById('carrito');
    const footer = document.getElementById('carrito-footer');

    if (carritoItems.length === 0) {
        container.innerHTML = '<p class="empty-msg" id="carrito-vacio">Agrega productos para crear la venta</p>';
        footer.style.display = 'none';
        return;
    }

    let html = '';
    let total = 0;

    carritoItems.forEach((item, index) => {
        total += item.subtotal;
        html += `
            <div class="carrito-item">
                <div class="carrito-item-top">
                    <div>
                        <div class="carrito-item-nombre">${item.nombre}</div>
                        <div class="carrito-item-ref">${item.referencia || ''} · $${formatearNumero(item.precio_unitario)} c/u</div>
                    </div>
                    <div class="carrito-item-subtotal">$${formatearNumero(item.subtotal)}</div>
                </div>
                <div class="carrito-item-bottom">
                    <div class="cantidad-control">
                        <button onclick="cambiarCantidad(${index}, -1)">−</button>
                        <span class="cantidad-valor">${item.cantidad}</span>
                        <button onclick="cambiarCantidad(${index}, 1)">+</button>
                    </div>
                    <button class="btn-quitar" onclick="quitarDelCarrito(${index})">🗑️ Quitar</button>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
    document.getElementById('carrito-total-valor').textContent = `$${formatearNumero(total)}`;
    footer.style.display = 'block';
}

function cambiarCantidad(index, delta) {
    const item = carritoItems[index];
    const nuevaCantidad = item.cantidad + delta;

    if (nuevaCantidad <= 0) {
        quitarDelCarrito(index);
        return;
    }

    if (nuevaCantidad > item.stock_disponible) {
        mostrarToast(`⚠️ Solo hay ${item.stock_disponible} unidades disponibles`, 'error');
        return;
    }

    item.cantidad = nuevaCantidad;
    item.subtotal = item.cantidad * item.precio_unitario;
    renderizarCarrito();
}

function quitarDelCarrito(index) {
    carritoItems.splice(index, 1);
    renderizarCarrito();
}

async function registrarVenta() {
    if (carritoItems.length === 0) {
        mostrarToast('Agrega productos primero', 'error');
        return;
    }

    const total = carritoItems.reduce((sum, item) => sum + item.subtotal, 0);

    try {
        // Si estamos editando una venta existente, eliminar la anterior primero
        if (window._ventaEditandoId) {
            const ventaAnterior = await dbSelectOne(
                'ventas',
                '*,detalle_ventas(*)',
                `id=eq.${window._ventaEditandoId}`
            );

            if (ventaAnterior && ventaAnterior.detalle_ventas) {
                // Devolver stock de la venta anterior
                for (const detalle of ventaAnterior.detalle_ventas) {
                    const producto = productosCache.find(p => p.id === detalle.producto_id);
                    if (producto) {
                        const nuevoStock = producto.unidad + detalle.cantidad;
                        await dbUpdate('productos', { unidad: nuevoStock }, `id=eq.${detalle.producto_id}`);
                    }
                }
            }

            // Eliminar detalles y venta anterior
            await dbDelete('detalle_ventas', `venta_id=eq.${window._ventaEditandoId}`);
            await dbDelete('ventas', `id=eq.${window._ventaEditandoId}`);

            // Recargar productos con stock actualizado
            await cargarProductos();
        }

        // 1. Crear la venta y obtener el ID
        const ventasCreadas = await dbInsert('ventas', {
            total: total,
            usuario_id: usuarioActual.id
        }, true);

        const venta = ventasCreadas[0];

        // 2. Crear los detalles de la venta
        const detalles = carritoItems.map(item => ({
            venta_id: venta.id,
            producto_id: item.producto_id,
            cantidad: item.cantidad,
            precio_unitario: item.precio_unitario,
            subtotal: item.subtotal
        }));

        await dbInsert('detalle_ventas', detalles);

        // 3. Descontar inventario
        for (const item of carritoItems) {
            const producto = productosCache.find(p => p.id === item.producto_id);
            if (producto) {
                const nuevoStock = producto.unidad - item.cantidad;
                await dbUpdate('productos', { unidad: nuevoStock }, `id=eq.${item.producto_id}`);
            }
        }

        // 4. Limpiar carrito y estado de edición
        const esEdicion = !!window._ventaEditandoId;
        carritoItems = [];
        window._ventaEditandoId = null;
        window._ventaEditandoDetalles = null;
        renderizarCarrito();

        // Restaurar título original
        document.querySelector('#vista-venta .page-title').textContent = '🧾 Nueva Venta';

        // 5. Recargar datos
        await cargarProductos();

        if (esEdicion) {
            mostrarToast(`✅ Venta #${venta.id} actualizada por $${formatearNumero(total)}`, 'success');
        } else {
            mostrarToast(`✅ Venta #${venta.id} registrada por $${formatearNumero(total)}`, 'success');
        }

    } catch (err) {
        mostrarToast('Error al registrar venta: ' + err.message, 'error');
        console.error('Error registrando venta:', err);
    }
}

// ========== HISTORIAL DE VENTAS ==========
async function cargarHistorial(periodo) {
    let desde, hasta;
    const ahora = new Date();
    const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());

    switch (periodo) {
        case 'hoy':
            desde = hoy.toISOString();
            hasta = new Date(hoy.getTime() + 86400000).toISOString();
            break;
        case 'ayer':
            desde = new Date(hoy.getTime() - 86400000).toISOString();
            hasta = hoy.toISOString();
            break;
        case 'semana':
            const inicioSemana = new Date(hoy);
            inicioSemana.setDate(hoy.getDate() - hoy.getDay());
            desde = inicioSemana.toISOString();
            hasta = new Date(hoy.getTime() + 86400000).toISOString();
            break;
        case 'mes':
            desde = new Date(ahora.getFullYear(), ahora.getMonth(), 1).toISOString();
            hasta = new Date(hoy.getTime() + 86400000).toISOString();
            break;
        default:
            return;
    }

    await cargarVentasEntre(desde, hasta);
}

function filtrarVentas(periodo, btnEl) {
    document.querySelectorAll('.btn-filtro').forEach(b => b.classList.remove('activo'));
    if (btnEl) btnEl.classList.add('activo');

    const rangoDiv = document.getElementById('rango-fechas');
    if (periodo === 'rango') {
        rangoDiv.style.display = 'block';
        return;
    }
    rangoDiv.style.display = 'none';

    cargarHistorial(periodo);
}

async function filtrarVentasRango() {
    const desde = document.getElementById('fecha-desde').value;
    const hasta = document.getElementById('fecha-hasta').value;

    if (!desde || !hasta) {
        mostrarToast('Selecciona ambas fechas', 'error');
        return;
    }

    const desdeISO = new Date(desde).toISOString();
    const hastaISO = new Date(new Date(hasta).getTime() + 86400000).toISOString();

    await cargarVentasEntre(desdeISO, hastaISO);
}

async function cargarVentasEntre(desde, hasta) {
    try {
        const filtros = `fecha=gte.${encodeURIComponent(desde)}&fecha=lt.${encodeURIComponent(hasta)}`;
        const ventas = await dbSelect(
            'ventas',
            '*,usuarios(nombre),detalle_ventas(*,productos(nombre,referencia))',
            filtros,
            'fecha.desc'
        );

        const totalVendido = ventas.reduce((sum, v) => sum + parseFloat(v.total), 0);

        // Actualizar resumen
        document.getElementById('historial-total').textContent = `$${formatearNumero(totalVendido)}`;
        document.getElementById('historial-cantidad').textContent = ventas.length;

        // Renderizar lista
        const container = document.getElementById('lista-historial');

        if (ventas.length === 0) {
            container.innerHTML = '<p class="empty-msg">No hay ventas en este período</p>';
            return;
        }

        container.innerHTML = '';
        ventas.forEach(v => {
            const fecha = new Date(v.fecha);
            const hora = fecha.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
            const fechaCorta = fecha.toLocaleDateString('es-CO', { day: '2-digit', month: 'short' });
            const empleado = v.usuarios ? v.usuarios.nombre : 'Desconocido';
            const numProductos = v.detalle_ventas ? v.detalle_ventas.length : 0;
            const desc = v.detalle_ventas
                ? v.detalle_ventas.map(d => d.productos ? d.productos.nombre : 'Producto').join(', ')
                : '';
            const descCorta = desc.length > 40 ? desc.substring(0, 40) + '...' : desc;

            container.innerHTML += `
                <div class="venta-item">
                    <div class="venta-info" onclick="verDetalleVenta(${v.id})">
                        <div class="venta-hora">${fechaCorta} · ${hora}</div>
                        <div class="venta-desc">${descCorta || `${numProductos} productos`}</div>
                        <div class="venta-empleado">👤 ${empleado}</div>
                    </div>
                    <div class="venta-derecha">
                        <div class="venta-monto">$${formatearNumero(v.total)}</div>
                        <div class="venta-acciones">
                            <button class="btn-venta-accion btn-editar-venta" onclick="editarVenta(${v.id})" title="Editar venta">✏️</button>
                            <button class="btn-venta-accion btn-eliminar-venta" onclick="eliminarVenta(${v.id})" title="Eliminar venta">🗑️</button>
                        </div>
                    </div>
                </div>
            `;
        });

    } catch (err) {
        console.error('Error cargando historial:', err);
        mostrarToast('Error cargando ventas', 'error');
    }
}

async function verDetalleVenta(ventaId) {
    try {
        const data = await dbSelectOne(
            'ventas',
            '*,usuarios(nombre),detalle_ventas(*,productos(nombre,referencia))',
            `id=eq.${ventaId}`
        );

        if (!data) {
            mostrarToast('No se encontró la venta', 'error');
            return;
        }

        const fecha = new Date(data.fecha);
        const fechaFormateada = fecha.toLocaleDateString('es-CO', {
            weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
        });
        const hora = fecha.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

        let html = `
            <div class="detalle-header">
                <div class="detalle-id">🧾 Venta #${data.id}</div>
                <div class="detalle-fecha">${fechaFormateada} · ${hora}</div>
                <div style="font-size:0.82rem; color:#718096; margin-top:4px;">👤 ${data.usuarios ? data.usuarios.nombre : 'Desconocido'}</div>
            </div>
            <div class="detalle-productos">
        `;

        if (data.detalle_ventas) {
            data.detalle_ventas.forEach(d => {
                const nombre = d.productos ? d.productos.nombre : 'Producto';
                const ref = d.productos && d.productos.referencia ? ` (${d.productos.referencia})` : '';
                html += `
                    <div class="detalle-producto-item">
                        <span class="dp-nombre">${nombre}${ref} x${d.cantidad}</span>
                        <span class="dp-subtotal">$${formatearNumero(d.subtotal)}</span>
                    </div>
                `;
            });
        }

        html += `
            </div>
            <div class="detalle-total">
                <span>TOTAL</span>
                <span>$${formatearNumero(data.total)}</span>
            </div>
        `;

        document.getElementById('detalle-venta-contenido').innerHTML = html;
        document.getElementById('modal-venta-detalle').style.display = 'flex';

    } catch (err) {
        console.error('Error cargando detalle:', err);
        mostrarToast('Error cargando detalle de venta', 'error');
    }
}

function cerrarModalVentaDetalle() {
    document.getElementById('modal-venta-detalle').style.display = 'none';
}

// ========== EDITAR VENTA ==========
async function editarVenta(ventaId) {
    try {
        const data = await dbSelectOne(
            'ventas',
            '*,usuarios(nombre),detalle_ventas(*,productos(nombre,referencia,unidad))',
            `id=eq.${ventaId}`
        );

        if (!data) {
            mostrarToast('No se encontró la venta', 'error');
            return;
        }

        // Cargar los items de la venta en el carrito para re-editar
        carritoItems = [];
        if (data.detalle_ventas) {
            data.detalle_ventas.forEach(d => {
                const productoEnCache = productosCache.find(p => p.id === d.producto_id);
                carritoItems.push({
                    producto_id: d.producto_id,
                    nombre: d.productos ? d.productos.nombre : 'Producto',
                    referencia: d.productos ? d.productos.referencia : '',
                    precio_unitario: parseFloat(d.precio_unitario),
                    cantidad: d.cantidad,
                    subtotal: parseFloat(d.subtotal),
                    stock_disponible: productoEnCache ? (productoEnCache.unidad + d.cantidad) : 999
                });
            });
        }

        // Guardar referencia de la venta que se está editando
        window._ventaEditandoId = ventaId;
        window._ventaEditandoDetalles = data.detalle_ventas || [];

        // Cambiar a vista de venta
        document.querySelectorAll('.vista-app').forEach(v => v.classList.remove('activa'));
        document.getElementById('vista-venta').classList.add('activa');
        document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('activo'));

        // Actualizar título para indicar edición
        document.querySelector('#vista-venta .page-title').textContent = `✏️ Editando Venta #${ventaId}`;

        renderizarCarrito();
        mostrarToast('📝 Editando venta - modifica y registra de nuevo', 'success');

    } catch (err) {
        console.error('Error editando venta:', err);
        mostrarToast('Error al cargar la venta para editar', 'error');
    }
}

// ========== ELIMINAR VENTA ==========
async function eliminarVenta(ventaId) {
    try {
        // 1. Obtener los detalles de la venta para devolver el stock
        const data = await dbSelectOne(
            'ventas',
            '*,detalle_ventas(*)',
            `id=eq.${ventaId}`
        );

        if (!data) {
            mostrarToast('No se encontró la venta', 'error');
            return;
        }

        // 2. Devolver stock de cada producto
        if (data.detalle_ventas) {
            for (const detalle of data.detalle_ventas) {
                const producto = productosCache.find(p => p.id === detalle.producto_id);
                if (producto) {
                    const nuevoStock = producto.unidad + detalle.cantidad;
                    await dbUpdate('productos', { unidad: nuevoStock }, `id=eq.${detalle.producto_id}`);
                }
            }
        }

        // 3. Eliminar detalles de la venta
        await dbDelete('detalle_ventas', `venta_id=eq.${ventaId}`);

        // 4. Eliminar la venta
        await dbDelete('ventas', `id=eq.${ventaId}`);

        // 5. Recargar datos
        await cargarProductos();
        await cargarHistorial('hoy');

        mostrarToast('🗑️ Venta eliminada y stock devuelto', 'success');

    } catch (err) {
        console.error('Error eliminando venta:', err);
        mostrarToast('Error al eliminar la venta: ' + err.message, 'error');
    }
}

// ========== DASHBOARD ==========
async function cargarDashboard() {
    // Fecha de hoy
    const ahora = new Date();
    document.getElementById('dashboard-fecha').textContent = ahora.toLocaleDateString('es-CO', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });

    const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    const manana = new Date(hoy.getTime() + 86400000);

    try {
        // Ventas de hoy
        const filtros = `fecha=gte.${encodeURIComponent(hoy.toISOString())}&fecha=lt.${encodeURIComponent(manana.toISOString())}`;
        const ventasHoy = await dbSelect(
            'ventas',
            '*,detalle_ventas(*,productos(nombre,referencia))',
            filtros,
            'fecha.desc'
        );

        const totalVentas = ventasHoy.reduce((sum, v) => sum + parseFloat(v.total), 0);
        document.getElementById('stat-total-ventas').textContent = `$${formatearNumero(totalVentas)}`;
        document.getElementById('stat-num-ventas').textContent = ventasHoy.length;

        // Total de productos
        document.getElementById('stat-total-productos').textContent = productosCache.length;

        // Stock bajo (5 o menos)
        const stockBajo = productosCache.filter(p => p.unidad <= 5).length;
        document.getElementById('stat-stock-bajo').textContent = stockBajo;

        // Últimas ventas
        const ultimasContainer = document.getElementById('ultimas-ventas');
        if (ventasHoy.length === 0) {
            ultimasContainer.innerHTML = '<p class="empty-msg">No hay ventas hoy todavía</p>';
        } else {
            ultimasContainer.innerHTML = '';
            ventasHoy.slice(0, 10).forEach(v => {
                const fecha = new Date(v.fecha);
                const hora = fecha.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
                const desc = v.detalle_ventas
                    ? v.detalle_ventas.map(d => d.productos ? d.productos.nombre : 'Producto').join(', ')
                    : '';
                const descCorta = desc.length > 35 ? desc.substring(0, 35) + '...' : desc;

                ultimasContainer.innerHTML += `
                    <div class="venta-item" onclick="verDetalleVenta(${v.id})">
                        <div class="venta-info">
                            <div class="venta-hora">${hora}</div>
                            <div class="venta-desc">${descCorta}</div>
                        </div>
                        <div class="venta-monto">$${formatearNumero(v.total)}</div>
                    </div>
                `;
            });
        }

    } catch (err) {
        console.error('Error cargando dashboard:', err);
    }
}

// ========== UTILIDADES ==========
function formatearNumero(num) {
    return parseFloat(num).toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

function mostrarToast(mensaje, tipo = '') {
    const toast = document.getElementById('toast');
    const toastMsg = document.getElementById('toast-msg');
    toastMsg.textContent = mensaje;
    toast.className = 'toast ' + tipo;
    toast.style.display = 'block';

    setTimeout(() => {
        toast.style.display = 'none';
    }, 3000);
}
