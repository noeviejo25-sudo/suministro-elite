/**
 * Suministro Elite — Backend
 * Servidor Express que sirve el frontend (carpeta /public) y expone una API
 * REST para leer/escribir los datos, persistidos en un archivo JSON local
 * (data/data.json). Pensado para un negocio pequeño/mediano; si el volumen
 * de datos o usuarios simultáneos crece mucho, migra a una base de datos
 * real (ver nota al final de este archivo).
 */

const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'data.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Persistencia ----------

function cargarDatos() {
  if (!fs.existsSync(DATA_FILE)) {
    const inicial = {
      compras: [],
      negocios: ["Clavichelas", "La BB", "Amlumiches", "La Cura", "Micheceviche"],
      historico: []
    };
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(inicial, null, 2));
    return inicial;
  }
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
}

function guardarDatos(datos) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(datos, null, 2));
}

let datos = cargarDatos();

// Serializa las escrituras para evitar condiciones de carrera si llegan
// varias peticiones al mismo tiempo (varios celulares capturando a la vez).
let colaEscritura = Promise.resolve();
function escribirSeguro(mutador) {
  colaEscritura = colaEscritura.then(async () => {
    datos = cargarDatos();
    mutador(datos);
    guardarDatos(datos);
  });
  return colaEscritura;
}

function genId(prefix) {
  return prefix + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
}

// ---------- Rutas API ----------

// Obtener todo de un jalón (compras, negocios, historico)
app.get('/api/data', (req, res) => {
  datos = cargarDatos();
  res.json(datos);
});

// ---- Compras ----

app.post('/api/compras', async (req, res) => {
  const body = req.body;
  if (!body.concepto || !body.negocio) {
    return res.status(400).json({ error: 'Falta concepto o negocio' });
  }
  const nuevo = {
    id: genId('c'),
    fecha: new Date().toISOString(),
    concepto: body.concepto,
    cantidad: parseFloat(body.cantidad) || 0,
    unidad: body.unidad || '',
    proveedor: body.proveedor || '',
    precio_final: parseFloat(body.precio_final) || 0,
    cuenta: body.cuenta || '',
    subcuenta: body.subcuenta || '',
    negocio: body.negocio,
    área: body.área || '',
    estado_compra: false,
  };
  await escribirSeguro((d) => d.compras.push(nuevo));
  res.json(nuevo);
});

app.put('/api/compras/:id', async (req, res) => {
  const { id } = req.params;
  const cambios = req.body;
  // El negocio no se puede modificar una vez creado el registro
  delete cambios.negocio;
  delete cambios.id;
  delete cambios.fecha;
  let actualizado = null;
  await escribirSeguro((d) => {
    const idx = d.compras.findIndex((c) => c.id === id);
    if (idx >= 0) {
      d.compras[idx] = { ...d.compras[idx], ...cambios };
      actualizado = d.compras[idx];
    }
  });
  if (!actualizado) return res.status(404).json({ error: 'No encontrado' });
  res.json(actualizado);
});

app.delete('/api/compras/:id', async (req, res) => {
  const { id } = req.params;
  await escribirSeguro((d) => {
    d.compras = d.compras.filter((c) => c.id !== id);
  });
  res.json({ ok: true });
});

// ---- Negocios ----

app.post('/api/negocios', async (req, res) => {
  const { nombre } = req.body;
  if (!nombre) return res.status(400).json({ error: 'Falta el nombre' });
  await escribirSeguro((d) => {
    if (!d.negocios.includes(nombre)) d.negocios.push(nombre);
  });
  res.json({ ok: true, negocios: datos.negocios });
});

app.delete('/api/negocios/:nombre', async (req, res) => {
  const nombre = decodeURIComponent(req.params.nombre);
  await escribirSeguro((d) => {
    d.negocios = d.negocios.filter((n) => n !== nombre);
  });
  res.json({ ok: true, negocios: datos.negocios });
});

// ---- Histórico / cierre de semana ----

app.post('/api/historico/nueva-semana', async (req, res) => {
  let resultado = null;
  await escribirSeguro((d) => {
    if (d.compras.length === 0) {
      resultado = { error: 'sin_datos' };
      return;
    }
    const fechas = d.compras.map((c) => new Date(c.fecha).getTime());
    const desde = new Date(Math.min(...fechas)).toISOString();
    const hasta = new Date().toISOString();
    const semana = { id: genId('h'), desde, hasta, compras: d.compras };
    d.historico.push(semana);
    d.compras = [];
    resultado = semana;
  });
  if (resultado && resultado.error) {
    return res.status(400).json(resultado);
  }
  res.json(resultado);
});

// ---------- Arranque ----------

app.listen(PORT, () => {
  console.log(`Suministro Elite corriendo en http://localhost:${PORT}`);
});

/**
 * NOTA SOBRE ESCALABILIDAD:
 * Este servidor guarda todo en un archivo JSON plano (data/data.json).
 * Es simple, no requiere instalar una base de datos, y funciona muy bien
 * para un negocio con pocos usuarios simultáneos (decenas, no miles).
 * Si en el futuro creces mucho (muchas sucursales, muchos usuarios a la
 * vez, necesidad de reportes pesados), lo ideal es migrar esta misma
 * lógica a SQLite o PostgreSQL. La estructura de las rutas API no
 * tendría que cambiar, solo cómo se guarda/lee "datos" internamente.
 */
