/**
 * Suministro Elite — Frontend
 * Toda la lógica de la interfaz. Habla con el backend propio (server.js)
 * a través de fetch() a /api/... en vez de usar almacenamiento de Claude.
 */

const NEGOCIO_COLORS = ["#c17f3e","#5aa0a8","#9b7fc1","#5a7fc1","#c15a6b","#8fae5a","#c1a15a","#5ac192"];
const AREAS = ["Barra","Cocina"];
const UNIDADES = ["pza","kg","litro","bolsa","paquete","caja"];

let state = {
  tab: 'pendientes',
  compras: [],
  negocios: [],
  historico: [],
  loading: true,
  sheetMode: null, // 'nueva' | 'detalle' | 'negocios' | 'historicoDetalle'
  sheetItem: null,
  historicoSel: null,
  form: {},
  apiOk: true,
  confirmDialog: null, // {message, onConfirm}
};

function askConfirm(message, onConfirm){
  state.confirmDialog = {message, onConfirm};
  render();
}

function negocioColor(nombre){
  const idx = state.negocios.indexOf(nombre);
  return NEGOCIO_COLORS[idx >= 0 ? idx % NEGOCIO_COLORS.length : 0];
}

function blankForm(){
  return {
    negocio: state.negocios[0] || '', área: "Barra", concepto: "", cantidad: 1, unidad: "pza",
    proveedor: "", precio_final: "", cuenta: "", subcuenta: "",
  };
}

// ---------- Llamadas a la API ----------

async function apiGet(url){
  const r = await fetch(url);
  if(!r.ok) throw new Error('Error al leer datos');
  return r.json();
}
async function apiSend(url, method, body){
  const r = await fetch(url, {
    method,
    headers: {'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined,
  });
  if(!r.ok) throw new Error('Error en la petición');
  return r.json();
}

async function loadData(){
  try{
    const d = await apiGet('/api/data');
    state.compras = d.compras;
    state.negocios = d.negocios;
    state.historico = d.historico;
    state.apiOk = true;
  }catch(e){
    state.apiOk = false;
    showToast('⚠ No se pudo conectar con el servidor');
  }
  state.loading = false;
  render();
}

async function agregarCompra(data){
  try{
    await apiSend('/api/compras', 'POST', data);
    await loadData();
  }catch(e){ showToast('⚠ No se pudo guardar la compra'); }
}

async function actualizarCompra(id, cambios){
  try{
    await apiSend(`/api/compras/${id}`, 'PUT', cambios);
    await loadData();
  }catch(e){ showToast('⚠ No se pudo actualizar'); }
}

async function eliminarCompra(id){
  try{
    await apiSend(`/api/compras/${id}`, 'DELETE');
    await loadData();
  }catch(e){ showToast('⚠ No se pudo eliminar'); }
}

async function agregarNegocio(nombre){
  try{
    await apiSend('/api/negocios', 'POST', {nombre});
    await loadData();
  }catch(e){ showToast('⚠ No se pudo agregar el negocio'); }
}

async function quitarNegocio(nombre){
  try{
    await apiSend(`/api/negocios/${encodeURIComponent(nombre)}`, 'DELETE');
    await loadData();
  }catch(e){ showToast('⚠ No se pudo quitar el negocio'); }
}

async function iniciarSemanaSiguiente(){
  try{
    const r = await fetch('/api/historico/nueva-semana', {method:'POST'});
    const data = await r.json();
    if(!r.ok){
      showToast(data.error === 'sin_datos' ? 'No hay compras que archivar todavía' : '⚠ Error al archivar');
      return;
    }
    await loadData();
    showToast('Semana archivada. Lista de compras reiniciada');
  }catch(e){ showToast('⚠ No se pudo archivar la semana'); }
}

// ---------- Utilidades ----------

function showToast(msg){
  const t = document.getElementById('toast');
  if(!t) return;
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'), 2200);
}

function money(n){
  return '$' + (Number(n)||0).toLocaleString('es-MX', {minimumFractionDigits:0, maximumFractionDigits:2});
}
function fmtFecha(iso){
  const d = new Date(iso);
  return d.toLocaleDateString('es-MX',{day:'2-digit',month:'short'}) + ' ' + d.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'});
}
function fmtFechaCorta(iso){
  const d = new Date(iso);
  return d.toLocaleDateString('es-MX',{day:'2-digit',month:'short',year:'2-digit'});
}

function exportarExcel(data, filename){
  if(typeof XLSX === 'undefined'){
    showToast('⚠ No se pudo cargar el módulo de Excel');
    return;
  }
  const rows = data.map(c=>({
    Fecha: fmtFecha(c.fecha),
    Concepto: c.concepto,
    Cantidad: c.cantidad,
    Unidad: c.unidad,
    Proveedor: c.proveedor,
    'Precio final': c.precio_final,
    Cuenta: c.cuenta,
    Subcuenta: c.subcuenta,
    Negocio: c.negocio,
    Área: c.área,
    Estado: c.estado_compra ? 'Comprado' : 'Pendiente',
  }));
  try{
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{wch:16},{wch:28},{wch:9},{wch:9},{wch:20},{wch:12},{wch:14},{wch:16},{wch:14},{wch:9},{wch:11}];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Compras');
    XLSX.writeFile(wb, filename);
    showToast('Descargando Excel…');
  }catch(e){
    showToast('⚠ Error al generar el Excel');
  }
}

// ---------- Render ----------

function render(){
  const root = document.getElementById('root');
  if(state.loading){
    root.innerHTML = `<div class="loading">Cargando Suministro Elite…</div>`;
    return;
  }
  root.innerHTML = `
    ${renderHeader()}
    <main>${renderTabContent()}</main>
    <div class="fab-wrap">${state.tab!=='historico' ? '<button class="fab" id="fabBtn">+</button>' : ''}</div>
    ${renderSheet()}
    <div class="overlay ${state.sheetMode?'show':''}" id="overlay"></div>
    <div class="toast" id="toast"></div>
    ${renderConfirmDialog()}
  `;
  attachEvents();
}

function renderConfirmDialog(){
  if(!state.confirmDialog) return '';
  return `
  <div class="confirm-overlay" id="confirmOverlay">
    <div class="confirm-box">
      <p>${state.confirmDialog.message}</p>
      <div class="confirm-actions">
        <button class="confirm-cancel" id="confirmCancelBtn">Cancelar</button>
        <button class="confirm-ok" id="confirmOkBtn">Sí, continuar</button>
      </div>
    </div>
  </div>`;
}

function renderHeader(){
  return `
  <header>
    <div class="brand">
      <h1>Suministro Elite</h1>
      <div class="gear" id="gearBtn">⚙</div>
    </div>
    <div class="tabs">
      <div class="tab ${state.tab==='pendientes'?'active':''}" data-tab="pendientes">Pendientes</div>
      <div class="tab ${state.tab==='comprados'?'active':''}" data-tab="comprados">Comprados</div>
      <div class="tab ${state.tab==='resumen'?'active':''}" data-tab="resumen">Resumen</div>
      <div class="tab ${state.tab==='historico'?'active':''}" data-tab="historico">Histórico</div>
    </div>
  </header>`;
}

function renderTabContent(){
  if(!state.apiOk){
    return `<div class="empty-state"><b>Sin conexión con el servidor</b>Revisa que el backend esté corriendo y recarga la página.</div>`;
  }
  if(state.tab==='resumen') return renderResumen();
  if(state.tab==='historico') return renderHistoricoLista();
  const comprado = state.tab==='comprados';
  const items = state.compras.filter(c=>c.estado_compra===comprado);
  if(items.length===0){
    return `<div class="empty-state"><b>${comprado?'Nada comprado aún':'Todo comprado 🎉'}</b>${comprado?'Los artículos que marques como comprados aparecerán aquí.':'No hay pendientes en este momento.'}</div>`;
  }
  const grupos = {};
  items.forEach(it=>{
    if(!grupos[it.negocio]) grupos[it.negocio] = [];
    grupos[it.negocio].push(it);
  });
  const negociosConDatos = Object.keys(grupos);
  return negociosConDatos.map(neg=>{
    const arr = grupos[neg];
    const total = arr.reduce((a,c)=>a+c.precio_final,0);
    return `
    <div class="negocio-group">
      <div class="negocio-title">
        <span class="negocio-dot" style="background:${negocioColor(neg)}"></span>
        ${neg}
        <span class="negocio-total">${money(total)}</span>
      </div>
      <div class="list">${arr.map(it=>renderCard(it)).join('')}</div>
    </div>`;
  }).join('');
}

function renderCard(it){
  return `
  <div class="card" data-id="${it.id}">
    <div class="card-left">
      <div class="check-circle ${it.estado_compra?'done':''}" data-quickcheck="${it.id}">${it.estado_compra?'✓':''}</div>
      <div class="card-info">
        <div class="card-name">${it.concepto}</div>
        <div class="card-meta">
          <span class="area-chip ${it.área.toLowerCase()}">${it.área}</span>
          ${it.cantidad} ${it.unidad}${it.proveedor ? ' · '+it.proveedor : ''}
        </div>
      </div>
    </div>
    <div class="card-right">
      <div class="price-tag">${money(it.precio_final)}</div>
      <div class="chevron">›</div>
    </div>
  </div>`;
}

function renderResumen(){
  const totalGeneral = state.compras.reduce((a,c)=>a+c.precio_final,0);
  const totalPendiente = state.compras.filter(c=>!c.estado_compra).reduce((a,c)=>a+c.precio_final,0);
  const negociosUsados = [...new Set(state.compras.map(c=>c.negocio))];
  const porNegocio = negociosUsados.map(n=>({
    nombre:n, color:negocioColor(n),
    total: state.compras.filter(c=>c.negocio===n).reduce((a,c)=>a+c.precio_final,0)
  }));
  const porArea = AREAS.map(a=>({
    nombre:a,
    total: state.compras.filter(c=>c.área===a).reduce((a2,c)=>a2+c.precio_final,0)
  }));

  return `
  <div class="resumen-section">
    <div class="resumen-grid2">
      <div class="stat"><div class="label">Total general</div><div class="value">${money(totalGeneral)}</div></div>
      <div class="stat"><div class="label">Pendiente por comprar</div><div class="value">${money(totalPendiente)}</div></div>
    </div>
  </div>
  <div class="resumen-section">
    <div class="section-title">Por negocio</div>
    ${porNegocio.length? porNegocio.map(n=>`
      <div class="resumen-card">
        <div class="name"><span class="negocio-dot" style="background:${n.color}"></span>${n.nombre}</div>
        <div class="amount">${money(n.total)}</div>
      </div>`).join('') : '<div class="empty-state">Sin datos aún</div>'}
  </div>
  <div class="resumen-section">
    <div class="section-title">Por área</div>
    ${porArea.map(a=>`
      <div class="resumen-card">
        <div class="name"><span class="area-chip ${a.nombre.toLowerCase()}">${a.nombre}</span></div>
        <div class="amount">${money(a.total)}</div>
      </div>`).join('')}
  </div>
  <button class="export-btn" id="exportarActualBtn">⬇ Exportar compras actuales a Excel</button>
  <button class="week-btn" id="iniciarSemanaBtn">📦 Iniciar compras de la semana siguiente</button>
  `;
}

function renderHistoricoLista(){
  if(state.historico.length===0){
    return `<div class="empty-state"><b>Sin semanas archivadas</b>Cuando uses "Iniciar compras de la semana siguiente" desde Resumen, aquí quedará guardado el histórico.</div>`;
  }
  const ordenado = [...state.historico].sort((a,b)=> new Date(b.hasta) - new Date(a.hasta));
  return `<div style="padding-top:10px;">${ordenado.map(h=>{
    const total = h.compras.reduce((a,c)=>a+c.precio_final,0);
    return `
    <div class="historico-item" data-hid="${h.id}">
      <div>
        <div class="dates">${fmtFechaCorta(h.desde)} — ${fmtFechaCorta(h.hasta)}</div>
        <div class="count">${h.compras.length} artículos</div>
      </div>
      <div class="amount">${money(total)}</div>
    </div>`;
  }).join('')}</div>`;
}

function renderHistoricoDetalle(h){
  const grupos = {};
  h.compras.forEach(it=>{
    if(!grupos[it.negocio]) grupos[it.negocio] = [];
    grupos[it.negocio].push(it);
  });
  const total = h.compras.reduce((a,c)=>a+c.precio_final,0);
  return `
  <div class="sheet show" id="sheet">
    <div class="sheet-handle"></div>
    <div class="sheet-title">Semana ${fmtFechaCorta(h.desde)} — ${fmtFechaCorta(h.hasta)}</div>
    <div class="resumen-grid2" style="padding:0 0 14px;">
      <div class="stat"><div class="label">Total semana</div><div class="value">${money(total)}</div></div>
      <div class="stat"><div class="label">Artículos</div><div class="value">${h.compras.length}</div></div>
    </div>
    ${Object.keys(grupos).map(neg=>`
      <div class="negocio-title" style="padding:0 0 8px;">
        <span class="negocio-dot" style="background:${negocioColor(neg)}"></span>${neg}
        <span class="negocio-total">${money(grupos[neg].reduce((a,c)=>a+c.precio_final,0))}</span>
      </div>
      ${grupos[neg].map(it=>`
        <div class="card" style="cursor:default;">
          <div class="card-left">
            <div class="check-circle ${it.estado_compra?'done':''}">${it.estado_compra?'✓':''}</div>
            <div class="card-info">
              <div class="card-name">${it.concepto}</div>
              <div class="card-meta"><span class="area-chip ${it.área.toLowerCase()}">${it.área}</span>${it.cantidad} ${it.unidad}</div>
            </div>
          </div>
          <div class="price-tag">${money(it.precio_final)}</div>
        </div>
      `).join('')}
    `).join('')}
    <button class="export-btn" id="exportarHistoricoBtn">⬇ Exportar esta semana a Excel</button>
    <button class="cancel-btn" id="cancelBtn">Cerrar</button>
  </div>`;
}

function renderSheet(){
  if(state.sheetMode==='nueva') return renderFormSheet();
  if(state.sheetMode==='detalle') return renderDetalleSheet();
  if(state.sheetMode==='negocios') return renderNegociosSheet();
  if(state.sheetMode==='historicoDetalle') return renderHistoricoDetalle(state.historicoSel);
  return '';
}

function selectOptions(list, selected){
  return list.map(v=>`<option value="${v}" ${v===selected?'selected':''}>${v}</option>`).join('');
}

function renderFormSheet(){
  const f = state.form;
  return `
  <div class="sheet show" id="sheet">
    <div class="sheet-handle"></div>
    <div class="sheet-title">Nueva compra</div>
    <div class="field">
      <label>Negocio</label>
      <select id="f_negocio">${selectOptions(state.negocios, f.negocio)}</select>
    </div>
    <div class="field">
      <label>Área</label>
      <select id="f_area">${selectOptions(AREAS, f.área)}</select>
    </div>
    <div class="field">
      <label>Concepto</label>
      <input id="f_concepto" type="text" placeholder="Ej. Limón, Ron Bacardí…" value="${f.concepto}" />
    </div>
    <div class="field-row">
      <div class="field">
        <label>Cantidad</label>
        <input id="f_cantidad" type="number" min="0" value="${f.cantidad}" />
      </div>
      <div class="field">
        <label>Unidad</label>
        <select id="f_unidad">${selectOptions(UNIDADES, f.unidad)}</select>
      </div>
    </div>
    <div class="field">
      <label>Proveedor</label>
      <input id="f_proveedor" type="text" placeholder="Opcional" value="${f.proveedor}" />
    </div>
    <div class="field">
      <label>Precio final</label>
      <input id="f_precio" type="number" min="0" step="0.01" placeholder="0.00" value="${f.precio_final}" />
    </div>
    <div class="field-row">
      <div class="field">
        <label>Cuenta</label>
        <input id="f_cuenta" type="text" placeholder="Ej. Insumos, Bebidas…" value="${f.cuenta}" />
      </div>
      <div class="field">
        <label>Subcuenta</label>
        <input id="f_subcuenta" type="text" placeholder="Opcional" value="${f.subcuenta}" />
      </div>
    </div>
    <button class="primary-btn" id="guardarBtn">Guardar</button>
    <button class="cancel-btn" id="cancelBtn">Cancelar</button>
  </div>`;
}

function renderDetalleSheet(){
  const it = state.sheetItem;
  return `
  <div class="sheet show" id="sheet">
    <div class="sheet-handle"></div>
    <div class="sheet-title">${it.concepto}</div>
    <div class="toggle-comprado ${it.estado_compra?'done':''}" id="toggleComprado">
      <span class="label">${it.estado_compra? '✓ Marcado como comprado' : 'Marcar como comprado'}</span>
      <span class="badge">${it.estado_compra?'Comprado':'Pendiente'}</span>
    </div>
    <div class="field">
      <label>Concepto</label>
      <input id="d_concepto" type="text" value="${it.concepto}" />
    </div>
    <div class="field-row">
      <div class="field">
        <label>Negocio</label>
        <div class="field-locked">🔒 ${it.negocio}</div>
      </div>
      <div class="field"><label>Área</label><select id="d_area">${selectOptions(AREAS, it.área)}</select></div>
    </div>
    <div class="field-row">
      <div class="field"><label>Cantidad</label><input id="d_cantidad" type="number" value="${it.cantidad}" /></div>
      <div class="field"><label>Unidad</label><select id="d_unidad">${selectOptions(UNIDADES, it.unidad)}</select></div>
    </div>
    <div class="field"><label>Proveedor</label><input id="d_proveedor" type="text" value="${it.proveedor}" /></div>
    <div class="field"><label>Precio final</label><input id="d_precio" type="number" step="0.01" value="${it.precio_final}" /></div>
    <div class="field-row">
      <div class="field"><label>Cuenta</label><input id="d_cuenta" type="text" value="${it.cuenta}" /></div>
      <div class="field"><label>Subcuenta</label><input id="d_subcuenta" type="text" value="${it.subcuenta}" /></div>
    </div>
    <div class="field" style="font-family:var(--mono); font-size:11px; color:var(--text-dim);">
      Capturado: ${fmtFecha(it.fecha)}
    </div>
    <button class="primary-btn" id="guardarDetalleBtn">Guardar cambios</button>
    <button class="danger-btn" id="eliminarBtn">Eliminar registro</button>
    <button class="cancel-btn" id="cancelBtn">Cerrar</button>
  </div>`;
}

function renderNegociosSheet(){
  return `
  <div class="sheet show" id="sheet">
    <div class="sheet-handle"></div>
    <div class="sheet-title">Negocios</div>
    <div>
      ${state.negocios.map(n=>`
        <div class="negocio-row">
          <div class="name"><span class="negocio-dot" style="background:${negocioColor(n)}"></span>${n}</div>
          <div class="remove" data-removenegocio="${n}">Quitar</div>
        </div>
      `).join('')}
    </div>
    <div class="add-negocio-row">
      <input id="nuevoNegocioInput" type="text" placeholder="Nombre del nuevo negocio" />
      <button id="agregarNegocioBtn">Agregar</button>
    </div>
    <button class="cancel-btn" id="cancelBtn" style="margin-top:14px;">Cerrar</button>
  </div>`;
}

function closeSheet(){
  state.sheetMode = null;
  state.sheetItem = null;
  state.historicoSel = null;
  render();
}

function attachEvents(){
  document.querySelectorAll('.tab').forEach(el=>{
    el.onclick = ()=>{ state.tab = el.dataset.tab; render(); };
  });

  const gearBtn = document.getElementById('gearBtn');
  if(gearBtn) gearBtn.onclick = ()=>{ state.sheetMode = 'negocios'; render(); };

  const fabBtn = document.getElementById('fabBtn');
  if(fabBtn) fabBtn.onclick = ()=>{
    state.form = blankForm();
    state.sheetMode = 'nueva';
    render();
  };

  document.querySelectorAll('.card[data-id]').forEach(el=>{
    el.onclick = (e)=>{
      if(e.target.dataset.quickcheck) return;
      const id = el.dataset.id;
      state.sheetItem = state.compras.find(c=>c.id===id);
      state.sheetMode = 'detalle';
      render();
    };
  });

  document.querySelectorAll('[data-quickcheck]').forEach(el=>{
    el.onclick = async (e)=>{
      e.stopPropagation();
      const id = el.dataset.quickcheck;
      const item = state.compras.find(c=>c.id===id);
      await actualizarCompra(id, {estado_compra: !item.estado_compra});
      showToast(!item.estado_compra ? 'Marcado como comprado' : 'Regresado a pendientes');
    };
  });

  document.querySelectorAll('[data-hid]').forEach(el=>{
    el.onclick = ()=>{
      const h = state.historico.find(x=>x.id===el.dataset.hid);
      state.historicoSel = h;
      state.sheetMode = 'historicoDetalle';
      render();
    };
  });

  const overlay = document.getElementById('overlay');
  if(overlay) overlay.onclick = closeSheet;
  const cancelBtn = document.getElementById('cancelBtn');
  if(cancelBtn) cancelBtn.onclick = closeSheet;

  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  if(confirmCancelBtn) confirmCancelBtn.onclick = ()=>{ state.confirmDialog = null; render(); };
  const confirmOkBtn = document.getElementById('confirmOkBtn');
  if(confirmOkBtn) confirmOkBtn.onclick = async ()=>{
    const cb = state.confirmDialog.onConfirm;
    state.confirmDialog = null;
    await cb();
  };

  const iniciarSemanaBtn = document.getElementById('iniciarSemanaBtn');
  if(iniciarSemanaBtn) iniciarSemanaBtn.onclick = ()=>{
    askConfirm('Esto archivará todas las compras actuales (pendientes y compradas) en el histórico, y comenzará una lista nueva vacía. ¿Continuar?', async ()=>{
      await iniciarSemanaSiguiente();
      render();
    });
  };

  const exportarActualBtn = document.getElementById('exportarActualBtn');
  if(exportarActualBtn) exportarActualBtn.onclick = ()=>{
    if(state.compras.length===0){ showToast('No hay compras que exportar todavía'); return; }
    exportarExcel(state.compras, `Compras_actuales_${new Date().toISOString().slice(0,10)}.xlsx`);
  };

  const exportarHistoricoBtn = document.getElementById('exportarHistoricoBtn');
  if(exportarHistoricoBtn) exportarHistoricoBtn.onclick = ()=>{
    const h = state.historicoSel;
    exportarExcel(h.compras, `Compras_semana_${h.desde.slice(0,10)}_a_${h.hasta.slice(0,10)}.xlsx`);
  };

  const guardarBtn = document.getElementById('guardarBtn');
  if(guardarBtn) guardarBtn.onclick = async ()=>{
    const data = {
      negocio: document.getElementById('f_negocio').value,
      área: document.getElementById('f_area').value,
      concepto: document.getElementById('f_concepto').value.trim(),
      cantidad: document.getElementById('f_cantidad').value,
      unidad: document.getElementById('f_unidad').value,
      proveedor: document.getElementById('f_proveedor').value.trim(),
      precio_final: document.getElementById('f_precio').value,
      cuenta: document.getElementById('f_cuenta').value.trim(),
      subcuenta: document.getElementById('f_subcuenta').value.trim(),
    };
    if(!data.concepto){ showToast('Falta el concepto'); return; }
    if(!data.negocio){ showToast('Agrega al menos un negocio primero (⚙ arriba)'); return; }
    guardarBtn.textContent = 'Guardando…';
    guardarBtn.disabled = true;
    await agregarCompra(data);
    closeSheet();
    showToast('Compra registrada');
  };

  const guardarDetalleBtn = document.getElementById('guardarDetalleBtn');
  if(guardarDetalleBtn) guardarDetalleBtn.onclick = async ()=>{
    const it = state.sheetItem;
    const cambios = {
      concepto: document.getElementById('d_concepto').value.trim(),
      área: document.getElementById('d_area').value,
      cantidad: parseFloat(document.getElementById('d_cantidad').value)||0,
      unidad: document.getElementById('d_unidad').value,
      proveedor: document.getElementById('d_proveedor').value.trim(),
      precio_final: parseFloat(document.getElementById('d_precio').value)||0,
      cuenta: document.getElementById('d_cuenta').value.trim(),
      subcuenta: document.getElementById('d_subcuenta').value.trim(),
    };
    guardarDetalleBtn.textContent = 'Guardando…';
    guardarDetalleBtn.disabled = true;
    await actualizarCompra(it.id, cambios);
    closeSheet();
    showToast('Cambios guardados');
  };

  const toggleComprado = document.getElementById('toggleComprado');
  if(toggleComprado) toggleComprado.onclick = async ()=>{
    const it = state.sheetItem;
    await actualizarCompra(it.id, {estado_compra: !it.estado_compra});
    state.sheetItem = {...it, estado_compra: !it.estado_compra};
    render();
  };

  const eliminarBtn = document.getElementById('eliminarBtn');
  if(eliminarBtn) eliminarBtn.onclick = ()=>{
    askConfirm('¿Eliminar este registro? Esta acción no se puede deshacer.', async ()=>{
      const it = state.sheetItem;
      await eliminarCompra(it.id);
      closeSheet();
      showToast('Registro eliminado');
    });
  };

  document.querySelectorAll('[data-removenegocio]').forEach(el=>{
    el.onclick = ()=>{
      const nombre = el.dataset.removenegocio;
      askConfirm(`¿Quitar "${nombre}" de la lista de negocios? Los registros ya capturados con este negocio no se borran.`, async ()=>{
        await quitarNegocio(nombre);
      });
    };
  });

  const agregarNegocioBtn = document.getElementById('agregarNegocioBtn');
  if(agregarNegocioBtn) agregarNegocioBtn.onclick = async ()=>{
    const input = document.getElementById('nuevoNegocioInput');
    const val = input.value.trim();
    if(!val) return;
    if(state.negocios.includes(val)){ showToast('Ese negocio ya existe'); return; }
    await agregarNegocio(val);
  };
}

render();
loadData();
