/* ═══════════════════════════════════════════════════
   ASSENT v2.1 — Compras.jsx
   Módulo: Gestão de Compras / Insumos / Estoque
   Coleções: compras | insumos | movimentacoes | despesas
   ═══════════════════════════════════════════════════ */

import { useState, useEffect, useMemo, useCallback } from "react";
import {
  ShoppingCart, Package, BarChart2, Plus, Edit2, Trash2, X,
  Eye, ChevronDown, AlertTriangle, CheckCircle, Clock, XCircle,
  Search, Filter, ArrowDown, ArrowUp, Layers, Ban, Barcode,
} from "lucide-react";

import { db } from "../lib/firebase";
import { fsError, fsSnapshotError } from "../utils/firestoreError";
import { useAuth } from "../contexts/AuthContext";
import { logAction, LOG_ACAO, LOG_MODULO } from "../lib/logAction";
import {
  collection, doc, onSnapshot, writeBatch, updateDoc, deleteDoc, getDoc,
  getDocs, query, where,
} from "firebase/firestore";

import  { useLicenca  }         from "../hooks/useLicenca";
import { BannerLimite }          from "../hooks/LicencaUI.jsx";
import { useComprasData }        from "../hooks/useComprasData";

/* ═══════════════════════════════════════════════════
   CONSTANTES
   ═══════════════════════════════════════════════════ */
const LIMITE_FREE_INSUMOS = 10;

const UNIDADES = ["kg", "g", "L", "ml", "un", "cx", "m", "cm", "pç", "sc", "fd"];

const METODOS_PAG = [
  { value: "dinheiro",       label: "Dinheiro" },
  { value: "pix",            label: "PIX" },
  { value: "transferencia",  label: "Transferência" },
  { value: "boleto",         label: "Boleto" },
  { value: "cartao_credito", label: "Cartão de Crédito" },
];

const MOTIVOS_SAIDA = [
  { value: "uso_interno", label: "Uso Interno" },
  { value: "ajuste",      label: "Ajuste de Estoque" },
  { value: "perda",       label: "Perda / Vencimento" },
  { value: "devolucao",   label: "Devolução ao Fornecedor" },
];

/* STATUS_COMPRA: usado APENAS para exibição e filtros.
   No formulário de cadastro, só pago/pendente aparecem.
   "cancelado" é atribuído pela ação de cancelamento, não pelo form. */
const STATUS_COMPRA = [
  { value: "pago",      label: "Pago" },
  { value: "pendente",  label: "Pendente" },
  { value: "cancelado", label: "Cancelado" },
];

/* ═══════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════ */
const fmtR$ = (v) =>
  `R$ ${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

const fmtData = (d) => {
  if (!d) return "—";
  try {
    const str = typeof d === "string" ? d : d.toDate?.().toISOString().slice(0,10) || String(d);
    const [ano, mes, dia] = str.slice(0, 10).split("-");
    return `${dia}/${mes}/${ano}`;
  } catch { return String(d); }
};

const hojeISO = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`;
};

/** Adiciona N dias a uma data YYYY-MM-DD */
const addDias = (dateISO, dias) => {
  const [ano, mes, dia] = dateISO.split("-").map(Number);
  const d = new Date(ano, mes - 1, dia + dias);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

/** Adiciona N meses a uma data YYYY-MM-DD, respeitando fim de mês */
const addMeses = (dateISO, meses) => {
  const [ano, mes, dia] = dateISO.split("-").map(Number);
  const d = new Date(ano, mes - 1 + meses, dia);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};

const parseBRL = (s) => parseFloat(String(s).replace(",", ".")) || 0;

/**
 * Resolve o nome do fornecedor em runtime pelo doc.id.
 * Fallback para fornecedorNome (docs legados criados antes da v2.2).
 */
const getNomeFornecedor = (compra, fornecedores) => {
  if (compra.fornecedorId) {
    const forn = fornecedores.find(f => f.id === compra.fornecedorId);
    if (forn) return forn.nome;
  }
  // fallback: docs antigos que ainda têm fornecedorNome salvo
  return compra.fornecedorNome || "—";
};

/* ── Helpers de ID sequencial (espelham Despesas.jsx) ── */
const gerarIdBase  = (cnt) => `D${String(cnt + 1).padStart(4, "0")}`;
const gerarIdShow  = (cnt, parcelaAtual = null, totalParcelas = null) => {
  const base = gerarIdBase(cnt);
  if (parcelaAtual && totalParcelas && totalParcelas > 1) return `${base}-${parcelaAtual}`;
  return base;
};

/* ═══════════════════════════════════════════════════
   CSS
   ═══════════════════════════════════════════════════ */
const CSS = `
  /* ── Tabs ── */
  .cp-tabs { display:flex; gap:4px; padding:14px 22px 0; background:var(--s1); border-bottom:1px solid var(--border); }
  .cp-tab {
    display:flex; align-items:center; gap:7px;
    padding:9px 18px; border-radius:8px 8px 0 0; cursor:pointer;
    font-family:'DM Sans',sans-serif; font-size:13px; font-weight:500;
    color:var(--text-3); background:transparent; border:1px solid transparent;
    border-bottom:none; transition:all .15s; margin-bottom:-1px;
  }
  .cp-tab:hover { color:var(--text-2); background:var(--s2); }
  .cp-tab.active { color:var(--gold); background:var(--s2); border-color:var(--border); border-bottom-color:var(--s2); }
  .cp-tab-badge {
    font-size:10px; background:var(--s3); color:var(--text-3);
    padding:1px 7px; border-radius:20px; font-weight:600;
  }
  .cp-tab.active .cp-tab-badge { background:rgba(200,165,94,0.15); color:var(--gold); }

  /* ── Topbar ── */
  .cp-topbar {
    padding:12px 22px; background:var(--s1); border-bottom:1px solid var(--border);
    display:flex; align-items:center; gap:12px; flex-wrap:wrap; flex-shrink:0;
  }
  .cp-topbar-title h2 { font-family:'Sora',sans-serif; font-size:15px; font-weight:600; color:var(--text); }
  .cp-topbar-title p  { font-size:11px; color:var(--text-2); margin-top:2px; }

  .cp-search {
    display:flex; align-items:center; gap:8px;
    background:var(--s2); border:1px solid var(--border);
    border-radius:8px; padding:7px 12px; width:220px;
  }
  .cp-search input {
    background:transparent; border:none; outline:none;
    color:var(--text); font-size:12px; width:100%;
    font-family:'DM Sans',sans-serif;
  }
  .cp-filter-group { display:flex; align-items:center; gap:6px; }
  .cp-filter-btn {
    padding:5px 11px; border-radius:6px; font-size:11px; font-weight:500;
    background:var(--s3); border:1px solid var(--border);
    color:var(--text-2); cursor:pointer; transition:all .13s;
    font-family:'DM Sans',sans-serif;
  }
  .cp-filter-btn:hover  { background:var(--s2); color:var(--text); }
  .cp-filter-btn.active { background:rgba(200,165,94,0.15); border-color:var(--gold); color:var(--gold); }

  .cp-btn-new {
    display:flex; align-items:center; gap:7px;
    padding:8px 16px; border-radius:9px;
    background:var(--gold); color:#0a0808;
    border:none; cursor:pointer;
    font-family:'DM Sans',sans-serif; font-size:13px; font-weight:600;
    white-space:nowrap; transition:opacity .13s, transform .1s; margin-left:auto;
  }
  .cp-btn-new:hover  { opacity:.88; }
  .cp-btn-new:active { transform:scale(.97); }

  /* ── Tabela genérica ── */
  .cp-table-wrap {
    background:var(--s1); border:1px solid var(--border);
    border-radius:12px; overflow:hidden; margin-bottom:20px;
  }
  .cp-table-hdr {
    padding:12px 18px; border-bottom:1px solid var(--border);
    display:flex; align-items:center; justify-content:space-between;
  }
  .cp-table-hdr-title {
    font-family:'Sora',sans-serif; font-size:13px;
    font-weight:600; color:var(--text);
  }
  .cp-count-badge {
    font-size:11px; font-weight:600; font-family:'Sora',sans-serif;
    background:var(--s3); border:1px solid var(--border-h);
    color:var(--text-2); padding:2px 10px; border-radius:20px;
  }

  /* Compras table */
  .cp-row-compra {
    display:grid;
    grid-template-columns:100px 160px 1fr 120px 110px 100px 110px;
    padding:10px 18px; gap:8px; border-bottom:1px solid var(--border);
    align-items:center; font-size:12px; color:var(--text-2);
  }
  .cp-row-compra:last-child { border-bottom:none; }
  .cp-row-compra:not(.cp-row-head):hover { background:rgba(255,255,255,.02); }
  .cp-row-head { background:var(--s2); }
  .cp-row-head span { font-size:10px; font-weight:500; letter-spacing:.06em; text-transform:uppercase; color:var(--text-3); }

  /* Insumos table */
  .cp-row-insumo {
    display:grid;
    grid-template-columns:1fr 80px 120px 100px 80px 90px;
    padding:10px 18px; gap:8px; border-bottom:1px solid var(--border);
    align-items:center; font-size:12px; color:var(--text-2);
  }
  .cp-row-insumo:last-child { border-bottom:none; }
  .cp-row-insumo:not(.cp-row-head):hover { background:rgba(255,255,255,.02); }

  /* Movimentacoes table */
  .cp-row-mov {
    display:grid;
    grid-template-columns:90px 1fr 80px 70px 120px 120px;
    padding:10px 18px; gap:8px; border-bottom:1px solid var(--border);
    align-items:center; font-size:12px; color:var(--text-2);
  }
  .cp-row-mov:last-child { border-bottom:none; }
  .cp-row-mov:not(.cp-row-head):hover { background:rgba(255,255,255,.02); }

  .cp-empty, .cp-loading {
    padding:48px 20px; text-align:center; color:var(--text-3); font-size:13px;
  }

  /* ── Estoque cards ── */
  .cp-estoque-grid {
    display:grid; grid-template-columns:repeat(auto-fill,minmax(200px,1fr)); gap:12px; margin-bottom:20px;
  }
  .cp-estoque-card {
    background:var(--s1); border:1px solid var(--border);
    border-radius:12px; padding:16px 18px;
    transition:border-color .15s;
  }
  .cp-estoque-card.alerta { border-color:rgba(224,82,82,.4); }
  .cp-estoque-card.ok     { border-color:rgba(72,199,142,.25); }
  .cp-estoque-nome {
    font-family:'Sora',sans-serif; font-size:13px; font-weight:600;
    color:var(--text); margin-bottom:6px; white-space:nowrap;
    overflow:hidden; text-overflow:ellipsis;
  }
  .cp-estoque-val {
    font-family:'Sora',sans-serif; font-size:22px; font-weight:700;
    color:var(--text);
  }
  .cp-estoque-val.alerta { color:var(--red); }
  .cp-estoque-val.ok     { color:var(--green); }
  .cp-estoque-unid { font-size:12px; color:var(--text-3); margin-left:4px; }
  .cp-estoque-min  { font-size:11px; color:var(--text-3); margin-top:4px; }
  .cp-estoque-alert-tag {
    display:inline-flex; align-items:center; gap:4px;
    font-size:10px; font-weight:600; letter-spacing:.04em; text-transform:uppercase;
    background:var(--red-d); color:var(--red);
    border:1px solid rgba(224,82,82,.25); border-radius:20px;
    padding:2px 8px; margin-top:6px;
  }

  /* ── Modal ── */
  .modal-overlay {
    position:fixed; inset:0; z-index:1000;
    background:rgba(0,0,0,.78); backdrop-filter:blur(5px);
    display:flex; align-items:center; justify-content:center;
    padding:20px; animation:cpFadeIn .15s ease;
  }
  @keyframes cpFadeIn { from{opacity:0} to{opacity:1} }
  @keyframes cpSlideUp {
    from{opacity:0;transform:translateY(14px)}
    to  {opacity:1;transform:translateY(0)}
  }
  .modal-box {
    background:var(--s1); border:1px solid var(--border-h);
    border-radius:16px; width:100%; max-width:560px;
    max-height:92vh; overflow-y:auto;
    box-shadow:0 28px 72px rgba(0,0,0,.65);
    animation:cpSlideUp .18s ease;
  }
  .modal-box-lg  { max-width:720px; }
  .modal-box-sm  { max-width:400px; }
  .modal-box::-webkit-scrollbar { width:3px; }
  .modal-box::-webkit-scrollbar-thumb { background:var(--text-3); border-radius:2px; }
  .modal-header {
    padding:18px 22px 14px; border-bottom:1px solid var(--border);
    display:flex; align-items:flex-start; justify-content:space-between; gap:12px;
  }
  .modal-title  { font-family:'Sora',sans-serif; font-size:15px; font-weight:600; color:var(--text); }
  .modal-sub    { font-size:12px; color:var(--text-2); margin-top:3px; }
  .modal-close  {
    width:30px; height:30px; border-radius:8px; flex-shrink:0;
    background:var(--s3); border:1px solid var(--border);
    display:flex; align-items:center; justify-content:center;
    cursor:pointer; margin-top:2px; transition:background .13s;
  }
  .modal-close:hover { background:var(--s2); border-color:var(--border-h); }
  .modal-body   { padding:18px 22px; }
  .modal-footer {
    padding:13px 22px; border-top:1px solid var(--border);
    display:flex; justify-content:flex-end; gap:10px;
  }

  /* Form */
  .form-group   { margin-bottom:14px; }
  .form-label   {
    display:block; font-size:10px; font-weight:600;
    letter-spacing:.07em; text-transform:uppercase;
    color:var(--text-2); margin-bottom:6px;
  }
  .form-label-req { color:var(--gold); margin-left:2px; }
  .form-input {
    width:100%; background:var(--s2); border:1px solid var(--border);
    border-radius:9px; padding:9px 12px; color:var(--text); font-size:13px;
    font-family:'DM Sans',sans-serif; outline:none;
    transition:border-color .15s,box-shadow .15s; box-sizing:border-box;
  }
  .form-input:focus { border-color:var(--gold); box-shadow:0 0 0 3px rgba(200,165,94,.1); }
  .form-input.err   { border-color:var(--red); }
  .form-error { font-size:11px; color:var(--red); margin-top:4px; }
  .form-row   { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
  .form-row-3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:10px; }
  .form-textarea {
    width:100%; background:var(--s2); border:1px solid var(--border);
    border-radius:9px; padding:9px 12px; color:var(--text); font-size:13px;
    font-family:'DM Sans',sans-serif; outline:none;
    transition:border-color .15s,box-shadow .15s; resize:vertical; min-height:64px;
    box-sizing:border-box;
  }
  .form-textarea:focus { border-color:var(--gold); box-shadow:0 0 0 3px rgba(200,165,94,.1); }

  /* Campo código de barras */
  .barcode-input-wrap {
    position:relative; display:flex; align-items:center;
  }
  .barcode-input-icon {
    position:absolute; left:10px; color:var(--text-3);
    display:flex; align-items:center; pointer-events:none;
    transition:color .15s;
  }
  .barcode-input-wrap:focus-within .barcode-input-icon { color:var(--gold); }
  .barcode-input-field { padding-left:32px !important; }

  .form-check-row {
    display:flex; align-items:center; gap:10px;
    padding:10px 14px; background:var(--s2); border:1px solid var(--border);
    border-radius:9px; cursor:pointer;
  }
  .form-check-row input[type=checkbox] { accent-color:var(--gold); width:15px; height:15px; cursor:pointer; }
  .form-check-label { font-size:13px; color:var(--text-2); cursor:pointer; }

  /* Buttons */
  .btn-primary {
    padding:9px 20px; border-radius:9px;
    background:var(--gold); color:#0a0808;
    border:none; cursor:pointer;
    font-family:'DM Sans',sans-serif; font-size:13px; font-weight:600;
    transition:opacity .13s,transform .1s;
  }
  .btn-primary:hover    { opacity:.88; }
  .btn-primary:active   { transform:scale(.97); }
  .btn-primary:disabled { opacity:.5; cursor:not-allowed; }
  .btn-secondary {
    padding:9px 20px; border-radius:9px;
    background:var(--s3); color:var(--text-2);
    border:1px solid var(--border); cursor:pointer;
    font-family:'DM Sans',sans-serif; font-size:13px;
    transition:background .13s,color .13s;
  }
  .btn-secondary:hover { background:var(--s2); color:var(--text); }
  .btn-danger {
    padding:9px 20px; border-radius:9px;
    background:var(--red-d); color:var(--red);
    border:1px solid rgba(224,82,82,.25); cursor:pointer;
    font-family:'DM Sans',sans-serif; font-size:13px;
    transition:background .13s;
  }
  .btn-danger:hover { background:rgba(224,82,82,.18); }
  .btn-icon {
    width:29px; height:29px; border-radius:7px;
    display:flex; align-items:center; justify-content:center;
    cursor:pointer; border:1px solid transparent;
    background:transparent; transition:all .13s; flex-shrink:0;
  }
  .btn-icon-edit { color:var(--blue); }
  .btn-icon-edit:hover { background:var(--blue-d); border-color:rgba(91,142,240,.2); }
  .btn-icon-del  { color:var(--red); }
  .btn-icon-del:hover  { background:var(--red-d); border-color:rgba(224,82,82,.2); }
  .btn-icon-view { color:var(--text-2); }
  .btn-icon-view:hover { background:var(--s3); border-color:var(--border); }
  .btn-icon-cancel { color:#e06a1a; }
  .btn-icon-cancel:hover { background:rgba(224,106,26,.12); border-color:rgba(224,106,26,.2); }
  .cp-row-actions { display:flex; align-items:center; gap:4px; justify-content:flex-end; }

  /* ── Itens da compra ── */
  .cp-itens-hdr {
    display:flex; align-items:center; justify-content:space-between;
    margin-bottom:10px;
  }
  .cp-itens-label {
    font-size:10px; font-weight:600; letter-spacing:.07em; text-transform:uppercase;
    color:var(--text-2);
  }
  .cp-btn-add-item {
    display:flex; align-items:center; gap:5px;
    padding:5px 12px; border-radius:7px;
    background:var(--s3); border:1px solid var(--border);
    color:var(--text-2); cursor:pointer; font-size:11px; font-weight:500;
    font-family:'DM Sans',sans-serif; transition:all .13s;
  }
  .cp-btn-add-item:hover { background:var(--s2); color:var(--text); border-color:var(--border-h); }
  .cp-item-row {
    display:grid; grid-template-columns:1fr 70px 70px 90px 28px;
    gap:8px; align-items:start; margin-bottom:8px;
  }
  .cp-item-subtotal {
    font-family:'Sora',sans-serif; font-size:12px; font-weight:600;
    color:var(--gold); padding:9px 0 9px 4px; white-space:nowrap;
  }
  .cp-btn-rem-item {
    width:28px; height:36px; border-radius:7px; margin-top:0;
    display:flex; align-items:center; justify-content:center;
    cursor:pointer; background:var(--red-d); padding:0;
    border:1px solid rgba(224,82,82,.25); color:rgba(255,255,255,0.85);
    transition:background .13s; flex-shrink:0;
  }
  .cp-btn-rem-item:hover { background:rgba(224,82,82,.2); }
  .cp-total-row {
    display:flex; justify-content:flex-end; align-items:center;
    gap:10px; padding:10px 0 0; border-top:1px solid var(--border); margin-top:4px;
  }
  .cp-total-label { font-size:12px; color:var(--text-2); }
  .cp-total-val { font-family:'Sora',sans-serif; font-size:16px; font-weight:700; color:var(--gold); }

  /* ── Status badges ── */
  .sb {
    display:inline-flex; align-items:center; gap:5px;
    padding:3px 9px; border-radius:20px;
    font-size:10px; font-weight:600; letter-spacing:.04em;
    text-transform:uppercase; white-space:nowrap;
  }
  .sb-pendente  { background:rgba(200,165,94,.12); border:1px solid rgba(200,165,94,.3); color:var(--gold); }
  .sb-pago      { background:rgba(72,199,142,.10); border:1px solid rgba(72,199,142,.25); color:var(--green); }
  .sb-cancelado { background:var(--s3); border:1px solid var(--border); color:var(--text-3); }
  .sb-entrada   { background:rgba(72,199,142,.10); border:1px solid rgba(72,199,142,.25); color:var(--green); }
  .sb-saida     { background:var(--red-d); border:1px solid rgba(224,82,82,.25); color:var(--red); }

  /* ── Modal detalhe compra ── */
  .cp-detalhe-section { margin-bottom:16px; }
  .cp-detalhe-title {
    font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:.07em;
    color:var(--text-3); margin-bottom:8px;
  }
  .cp-detalhe-row {
    display:flex; justify-content:space-between; align-items:center;
    font-size:12px; color:var(--text-2); padding:5px 0;
    border-bottom:1px solid rgba(255,255,255,.04);
  }
  .cp-detalhe-row:last-child { border-bottom:none; }
  .cp-detalhe-row strong { color:var(--text); }
  .cp-itens-det-row {
    display:grid; grid-template-columns:1fr 60px 80px 80px;
    font-size:12px; color:var(--text-2); padding:7px 10px;
    background:var(--s2); border-radius:6px; margin-bottom:4px;
    gap:8px; align-items:center;
  }
  .cp-itens-det-head { font-size:10px; font-weight:600; text-transform:uppercase; letter-spacing:.06em; color:var(--text-3); }

  /* Toggle ativo */
  .cp-toggle {
    position:relative; width:36px; height:20px; cursor:pointer;
  }
  .cp-toggle input { opacity:0; width:0; height:0; }
  .cp-toggle-slider {
    position:absolute; inset:0; border-radius:20px;
    background:var(--s3); border:1px solid var(--border);
    transition:background .2s;
  }
  .cp-toggle-slider:before {
    content:""; position:absolute; width:14px; height:14px;
    border-radius:50%; background:var(--text-3);
    top:2px; left:2px; transition:transform .2s, background .2s;
  }
  .cp-toggle input:checked + .cp-toggle-slider { background:rgba(72,199,142,.2); border-color:rgba(72,199,142,.4); }
  .cp-toggle input:checked + .cp-toggle-slider:before { transform:translateX(16px); background:var(--green); }

  /* Confirm */
  .confirm-body { padding:26px 22px; text-align:center; font-size:13px; color:var(--text-2); line-height:1.6; }
  .confirm-icon { font-size:32px; margin-bottom:12px; }
  .confirm-body strong { color:var(--text); }

  /* Parcelamento info */
  .cp-parcel-info {
    background:rgba(200,165,94,.06); border:1px solid rgba(200,165,94,.2);
    border-radius:9px; padding:10px 14px; margin-top:10px;
    font-size:12px; color:var(--text-2);
  }
  .cp-parcel-info strong { color:var(--gold); }

  /* Info DRE badge */
  .cp-dre-info {
    display:flex; align-items:center; gap:8px;
    background:rgba(72,199,142,.06); border:1px solid rgba(72,199,142,.18);
    border-radius:8px; padding:8px 12px; margin-top:10px;
    font-size:11px; color:var(--green);
  }
  .cp-dre-info.pendente {
    background:rgba(200,165,94,.06); border-color:rgba(200,165,94,.2);
    color:var(--gold);
  }
`;

const fmtMetodoPag = (v) => {
  const mapa = {
    cartao:    "Cartão",
    parcelado: "Parcelado (legado)",
  };
  return METODOS_PAG.find(m => m.value === v)?.label || mapa[v] || v || "—";
};

/* ═══════════════════════════════════════════════════
   COMPONENTES AUXILIARES
   ═══════════════════════════════════════════════════ */
function StatusBadgeCompra({ status }) {
  const cfg = {
    pago:      { cls:"sb-pago",      icon:<CheckCircle size={9}/>,   label:"Pago"      },
    pendente:  { cls:"sb-pendente",  icon:<Clock       size={9}/>,   label:"Pendente"  },
    cancelado: { cls:"sb-cancelado", icon:<XCircle     size={9}/>,   label:"Cancelado" },
  }[status] || { cls:"sb-pendente", icon:null, label: status };
  return <span className={`sb ${cfg.cls}`}>{cfg.icon} {cfg.label}</span>;
}

function Toggle({ checked, onChange }) {
  return (
    <label className="cp-toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="cp-toggle-slider" />
    </label>
  );
}

/* ═══════════════════════════════════════════════════
   MODAL: Nova / Editar Compra
   ═══════════════════════════════════════════════════ */
function ModalNovaCompra({ compra, fornecedores, insumos, uid, onClose, onSaved, nomeUsuario, cargo }) {
  const isEdit = !!compra;

  const [form, setForm] = useState({
    fornecedorNome:  compra && getNomeFornecedor(compra, fornecedores) !== "—" ? getNomeFornecedor(compra, fornecedores) : "",
    data:            compra?.data            || hojeISO(),
    /* status no form: apenas "pago" ou "pendente".
       "cancelado" é atribuído somente via ação de cancelamento. */
    status:          (compra?.status === "cancelado" ? "pendente" : compra?.status) || "pago",
    metodoPagamento: compra?.metodoPagamento || "pix",
    numParcelas:     compra?.numParcelas     || 2,
    vencimento:      compra?.vencimento      || "",
    observacao:      compra?.observacao      || "",
    /* cartão de crédito: se já está pago na hora */
    cartaoPago:      compra?.cartaoPago      ?? true,
    /* boleto/cartão: parcelado ou à vista */
    modoParcelamento: compra?.modoParcelamento || "avista",
    /* boleto parcelado: vencimento de cada parcela individualmente */
    vencimentosParcelas: compra?.vencimentosParcelas || [],
  });

  const [itens, setItens] = useState(
    compra?.itens?.length > 0
      ? compra.itens.map(i => ({ ...i, insumoId: i.insumoId, quantidade: String(i.quantidade), valorUnitario: String(i.valorUnitario) }))
      : [{ insumoId: "", insumoNome: "", unidade: "", quantidade: "", valorUnitario: "" }]
  );

  const [erros,    setErros]    = useState({});
  const [salvando, setSalvando] = useState(false);

  /* Derived flags */
  const isCartao   = form.metodoPagamento === "cartao_credito";
  const isBoleto   = form.metodoPagamento === "boleto";
  const isParcelado = (isCartao || isBoleto) && form.modoParcelamento === "parcelado";
  /* Cartão pago na hora: só aplica quando cartão E não parcelado */
  const isCartaoPagoAgora = isCartao && !isParcelado && form.cartaoPago;

  /* Quando muda método de pagamento, ajusta defaults */
  const set = useCallback((campo, valor) => {
    setForm(f => {
      const novo = { ...f, [campo]: valor };
      if (campo === "metodoPagamento") {
        /* Reseta modo parcelamento ao trocar método */
        novo.modoParcelamento = "avista";
        if (valor === "cartao_credito") {
          novo.cartaoPago = true;
          novo.status = "pago";
        } else if (valor === "boleto") {
          novo.cartaoPago = false;
          novo.status = "pendente";
        } else {
          /* outros métodos: mantém status atual */
        }
      }
      if (campo === "numParcelas" && f.metodoPagamento === "boleto" && f.modoParcelamento === "parcelado") {
        const n = Number(valor);
        const arr = Array.from({ length: n }, (_, i) => (f.vencimentosParcelas || [])[i] || "");
        novo.vencimentosParcelas = arr;
      }
      if (campo === "modoParcelamento") {
        novo.status = valor === "parcelado" ? "pendente" : (isCartao ? (f.cartaoPago ? "pago" : "pendente") : "pendente");
        if (valor === "parcelado" && f.metodoPagamento === "boleto") {
          const n = Number(f.numParcelas) || 2;
          novo.vencimentosParcelas = Array.from({ length: n }, () => "");
        }
      }
      if (campo === "cartaoPago") {
        novo.status = valor ? "pago" : "pendente";
      }
      return novo;
    });
    setErros(e => ({ ...e, [campo]: "" }));
  }, [isCartao]);

  const setVencParcela = useCallback((idx, valor) => {
    setForm(f => {
      const arr = [...(f.vencimentosParcelas || [])];
      arr[idx] = valor;
      return { ...f, vencimentosParcelas: arr };
    });
    setErros(e => ({ ...e, [`vencParc_${idx}`]: "" }));
  }, []);

  const setItem = useCallback((idx, campo, valor) => {
    setItens(prev => {
      const copia = [...prev];
      copia[idx] = { ...copia[idx], [campo]: valor };
      if (campo === "insumoId") {
        const ins = insumos.find(i => i.id === valor);
        copia[idx].insumoNome = ins?.nome || "";
        copia[idx].unidade    = ins?.unidade || "";
      }
      return copia;
    });
  }, [insumos]);

  const addItem = () =>
    setItens(prev => [...prev, { insumoId:"", insumoNome:"", unidade:"", quantidade:"", valorUnitario:"" }]);

  const remItem = (idx) =>
    setItens(prev => prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev);

  const calcSubtotal = (item) => {
    const q = parseBRL(item.quantidade);
    const v = parseBRL(item.valorUnitario);
    return isNaN(q) || isNaN(v) ? 0 : q * v;
  };

  const valorTotal = itens.reduce((s, it) => s + calcSubtotal(it), 0);

  /* Boleto parcelado usa vencimentos individuais por parcela */
  const isBoletoParcelado = isBoleto && isParcelado;
  /* Precisa de vencimento único se: pendente sem parcelamento, cartão parcelado, ou boleto à vista */
  const precisaVencimento = (!isBoletoParcelado && !isCartaoPagoAgora) &&
    ((form.status === "pendente" && !isParcelado) || (isParcelado && !isBoleto) || (isBoleto && !isParcelado));

  const validar = () => {
    const e = {};
    if (!form.data)            e.data         = "Data é obrigatória.";
    if (!form.metodoPagamento) e.metodoPagamento = "Selecione o método.";
    if (precisaVencimento && !form.vencimento) e.vencimento = "Informe o vencimento.";
    if (isParcelado && (isNaN(form.numParcelas) || form.numParcelas < 2))
      e.numParcelas = "Mínimo 2 parcelas.";

    /* Boleto parcelado: cada parcela precisa de vencimento individual */
    if (isBoletoParcelado) {
      const n = Number(form.numParcelas);
      for (let i = 0; i < n; i++) {
        if (!form.vencimentosParcelas?.[i])
          e[`vencParc_${i}`] = "Informe o vencimento.";
      }
    }

    itens.forEach((it, i) => {
      if (!it.insumoId)        e[`item_ins_${i}`] = "Selecione o insumo.";
      if (parseBRL(it.quantidade) <= 0) e[`item_qtd_${i}`] = "Qtd inválida.";
      if (parseBRL(it.valorUnitario) <= 0) e[`item_val_${i}`] = "Valor inválido.";
    });

    if (valorTotal <= 0) e.itens = "Adicione ao menos um item com valor.";
    setErros(e);
    return Object.keys(e).length === 0;
  };

  const handleSalvar = async () => {
    if (!validar()) return;
    setSalvando(true);

    try {
      const nomeDigitado = form.fornecedorNome.trim();
      const forn         = nomeDigitado
        ? fornecedores.find(f => (f.nome || "").trim().toLowerCase() === nomeDigitado.toLowerCase())
        : null;
      const fornecedorId        = forn?.id || "";
      const fornecedorNomeLivre = forn ? null : (nomeDigitado || null);
      const nomeFornecedor      = forn?.nome || nomeDigitado || "Fornecedor";
      const now       = new Date().toISOString();
      const itensFinais = itens.map(it => ({
        insumoId:      it.insumoId,
        insumoNome:    it.insumoNome,
        quantidade:    parseBRL(it.quantidade),
        unidade:       it.unidade || "",
        valorUnitario: parseBRL(it.valorUnitario),
        subtotal:      calcSubtotal(it),
      }));

      const compraData = {
        fornecedorId,
        fornecedorNome:  fornecedorNomeLivre,
        data:            form.data,
        itens:           itensFinais,
        valorTotal,
        status:          form.status,
        metodoPagamento: form.metodoPagamento,
        parcelado:       isParcelado,
        numParcelas:     isParcelado ? Number(form.numParcelas) : 1,
        modoParcelamento:form.modoParcelamento,
        cartaoPago:      isCartao ? form.cartaoPago : null,
        vencimento:      precisaVencimento ? form.vencimento : null,
        vencimentosParcelas: isBoletoParcelado ? form.vencimentosParcelas : null,
        observacao:      form.observacao.trim(),
        criadoEm:        isEdit ? (compra.criadoEm || now) : now,
        atualizadoEm:    now,
      };

      if (isEdit) {
        /* Edição: atualiza apenas a doc de compra (sem recriar movimentações/despesas) */
        await updateDoc(doc(collection(db, "users", uid, "compras"), compra.id), compraData);
        await logAction({ tenantUid: uid, nomeUsuario, cargo, acao: LOG_ACAO.EDITAR, modulo: LOG_MODULO.COMPRAS, descricao: `Editou Compra de ${nomeFornecedor}` });
      } else {
        /* Criação: writeBatch atômico */
        const batch = writeBatch(db);

        /* 1 — Compra */
        const compraRef = doc(collection(db, "users", uid, "compras"));
        const compraId  = compraRef.id;
        batch.set(compraRef, compraData);

        /* 2 — Movimentações (entrada por item) */
        itensFinais.forEach(it => {
          const movRef = doc(collection(db, "users", uid, "movimentacoes"));
          batch.set(movRef, {
            insumoId:      it.insumoId,
            insumoNome:    it.insumoNome,
            tipo:          "entrada",
            quantidade:    it.quantidade,
            unidade:       it.unidade,
            motivo:        "compra",
            compraId,
            fornecedorId,
            valorUnitario: it.valorUnitario,
            data:          form.data,
            observacao:    form.observacao.trim(),
            criadoEm:      now,
          });
        });

        /* ─────────────────────────────────────────────────────
           3 — DESPESAS (lançamento financeiro para DRE)

           Regra:
           • Pago        → 1 doc em despesas  status:"pago"     → DRE computa como despesa realizada
           • Pendente    → 1 doc em despesas  status:"pendente" → módulo Despesas e DRE (a vencer)
           • Parcelado   → N docs em despesas status:"pendente" → um por parcela, vencimentos mensais

           idShow: lido do contador users/{uid}.despesaIdCnt — mesmo padrão de Despesas.jsx
        ───────────────────────────────────────────────────── */

        /* Lê o contador ANTES de commitar o batch */
        const userRef  = doc(db, "users", uid);
        const userSnap = await getDoc(userRef);
        let cnt = (userSnap.exists() ? userSnap.data().despesaIdCnt : 0) || 0;

        const despesaBase = {
          fornecedorId,
          fornecedorNome:  fornecedorNomeLivre,
          metodoPagamento: form.metodoPagamento,
          categoria:       "Compras",
          origem:          "compra",
          referenciaId:    compraId,
          observacoes:     form.observacao.trim(),
          dataCriacao:     now,
          dataAtualizacao: now,
        };

        if (isParcelado) {
          /* Parcelado (boleto ou cartão) → N docs pendentes */
          const nParc     = Number(form.numParcelas);
          const vlParcela = Number((valorTotal / nParc).toFixed(2));

          for (let i = 0; i < nParc; i++) {
            const idShow  = gerarIdShow(cnt, i + 1, nParc);
            const docId   = `${gerarIdBase(cnt)}-${i + 1}-${Date.now()}-${i}`;
            const despRef = doc(db, "users", uid, "despesas", docId);
            const metodoLabel = form.metodoPagamento === "cartao_credito" ? "Cartão de Crédito" : "Boleto";
            /* Boleto parcelado usa data individual; cartão usa addMeses */
            const vencParcela = isBoleto
              ? (form.vencimentosParcelas?.[i] || form.vencimento)
              : addMeses(form.vencimento, i);
            batch.set(despRef, {
              ...despesaBase,
              idShow,
              parcelado:      true,
              descricao:      `Compra ${forn?.nome || ""} — parcela ${i + 1}/${nParc} (${metodoLabel})`,
              valor:          vlParcela,
              valorTotal:     vlParcela,
              data:           form.data,
              dataCompetencia:form.data,
              vencimento:     vencParcela,
              dataVencimento: vencParcela,
              status:         "pendente",
              parcelaAtual:   i + 1,
              totalParcelas:  nParc,
            });
          }
          cnt++;

        } else if (isCartaoPagoAgora) {
          /* Cartão de crédito pago na hora → 1 doc PAGO com dataPagamento = data da compra */
          const idShow  = gerarIdShow(cnt);
          const docId   = `${gerarIdBase(cnt)}-${Date.now()}`;
          const despRef = doc(db, "users", uid, "despesas", docId);
          batch.set(despRef, {
            ...despesaBase,
            idShow,
            descricao:      `Compra — ${nomeFornecedor} (Cartão de Crédito)`,
            valor:          valorTotal,
            valorTotal,
            data:           form.data,
            dataCompetencia:form.data,
            dataPagamento:  form.data,
            vencimento:     form.data,
            dataVencimento: form.data,
            status:         "pago",
            parcelado:      false,
            parcelaAtual:   null,
            totalParcelas:  null,
          });
          cnt++;

        } else if (form.status === "pago") {
          /* Pago à vista (dinheiro, pix, transferência) → 1 doc pago */
          const idShow  = gerarIdShow(cnt);
          const docId   = `${gerarIdBase(cnt)}-${Date.now()}`;
          const despRef = doc(db, "users", uid, "despesas", docId);
          batch.set(despRef, {
            ...despesaBase,
            idShow,
            descricao:      `Compra — ${nomeFornecedor}`,
            valor:          valorTotal,
            valorTotal,
            data:           form.data,
            dataCompetencia:form.data,
            dataPagamento:  form.data,
            vencimento:     form.data,
            dataVencimento: form.data,
            status:         "pago",
            parcelado:      false,
            parcelaAtual:   null,
            totalParcelas:  null,
          });
          cnt++;

        } else {
          /* Pendente à vista (boleto à vista, cartão não pago, etc.) → 1 doc pendente */
          const idShow  = gerarIdShow(cnt);
          const docId   = `${gerarIdBase(cnt)}-${Date.now()}`;
          const despRef = doc(db, "users", uid, "despesas", docId);
          batch.set(despRef, {
            ...despesaBase,
            idShow,
            descricao:      `Compra — ${nomeFornecedor}`,
            valor:          valorTotal,
            valorTotal,
            data:           form.data,
            dataCompetencia:form.data,
            vencimento:     form.vencimento,
            dataVencimento: form.vencimento,
            status:         "pendente",
            parcelado:      false,
            parcelaAtual:   null,
            totalParcelas:  null,
          });
          cnt++;
        }

        /* Atualiza o contador no mesmo batch → atômico */
        batch.set(userRef, { despesaIdCnt: cnt }, { merge: true });

        await batch.commit();
      }

      onSaved();
      onClose();
    } catch (err) {
      fsError(err, "Compras:salvarCompra");
      alert("Erro ao salvar compra. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  /* Label do info DRE na parte inferior do form */
  const dreInfoMsg = isParcelado
    ? `${form.numParcelas >= 2 ? form.numParcelas : "N"}× de ${fmtR$(form.numParcelas >= 2 ? valorTotal / form.numParcelas : 0)} lançadas em Despesas (pendente)`
    : isCartaoPagoAgora
      ? `${fmtR$(valorTotal)} lançado no DRE como despesa paga (Cartão — data da compra)`
      : form.status === "pago"
        ? `${fmtR$(valorTotal)} lançado no DRE como despesa paga`
        : `${fmtR$(valorTotal)} lançado em Despesas como pendente`;

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-lg">
        <div className="modal-header">
          <div>
            <div className="modal-title">{isEdit ? "Editar Compra" : "Nova Compra"}</div>
            <div className="modal-sub">Preencha os dados e os insumos recebidos</div>
          </div>
          <button className="modal-close" onClick={onClose}><X size={14} color="var(--text-2)"/></button>
        </div>

        <div className="modal-body">
          {/* Fornecedor + Data */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Fornecedor</label>
              <input className="form-input" list="cp-fornecedores-list"
                placeholder="Selecione ou digite o nome..."
                value={form.fornecedorNome} onChange={e => set("fornecedorNome", e.target.value)} />
              <datalist id="cp-fornecedores-list">
                {fornecedores.filter(f => f.status !== "inativo").map(f =>
                  <option key={f.id} value={f.nome} />
                )}
              </datalist>
            </div>
            <div className="form-group">
              <label className="form-label">Data da Compra <span className="form-label-req">*</span></label>
              <input type="date" className={`form-input${erros.data?" err":""}`}
                value={form.data} onChange={e => set("data", e.target.value)} />
              {erros.data && <div className="form-error">{erros.data}</div>}
            </div>
          </div>

          {/* Método de Pagamento */}
          <div className="form-group">
            <label className="form-label">Método de Pagamento <span className="form-label-req">*</span></label>
            <select className={`form-input${erros.metodoPagamento?" err":""}`}
              value={form.metodoPagamento} onChange={e => set("metodoPagamento", e.target.value)}>
              {METODOS_PAG.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            {erros.metodoPagamento && <div className="form-error">{erros.metodoPagamento}</div>}
          </div>

          {/* ── Cartão de Crédito ── */}
          {isCartao && (
            <div style={{background:"var(--s2)",border:"1px solid var(--border)",borderRadius:10,padding:"14px 16px",marginBottom:14}}>
              <div style={{fontSize:11,fontWeight:600,letterSpacing:".06em",textTransform:"uppercase",color:"var(--text-3)",marginBottom:12}}>
                Opções — Cartão de Crédito
              </div>

              {/* Pago agora? */}
              <label className="form-check-row" style={{marginBottom:12}}
                onClick={() => set("cartaoPago", !form.cartaoPago)}>
                <input type="checkbox" checked={form.cartaoPago} readOnly />
                <span className="form-check-label">
                  Já pago na hora (lançar como <strong style={{color:"var(--green)"}}>pago</strong> com data de hoje)
                </span>
              </label>

              {/* Parcelado ou à vista */}
              {!form.cartaoPago && (
                <div className="form-row" style={{marginBottom:0}}>
                  <div className="form-group" style={{marginBottom:0}}>
                    <label className="form-label">Forma</label>
                    <select className="form-input" value={form.modoParcelamento}
                      onChange={e => set("modoParcelamento", e.target.value)}>
                      <option value="avista">À Vista (pendente)</option>
                      <option value="parcelado">Parcelado</option>
                    </select>
                  </div>
                  {/* Se não parcelado, mostra status */}
                  {form.modoParcelamento === "avista" && (
                    <div className="form-group" style={{marginBottom:0}}>
                      <label className="form-label">Status</label>
                      <select className="form-input" value={form.status}
                        onChange={e => set("status", e.target.value)}>
                        <option value="pendente">Pendente</option>
                        <option value="pago">Pago</option>
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Boleto ── */}
          {isBoleto && (
            <div style={{background:"var(--s2)",border:"1px solid var(--border)",borderRadius:10,padding:"14px 16px",marginBottom:14}}>
              <div style={{fontSize:11,fontWeight:600,letterSpacing:".06em",textTransform:"uppercase",color:"var(--text-3)",marginBottom:12}}>
                Opções — Boleto
              </div>
              <div className="form-group" style={{marginBottom: form.modoParcelamento === "parcelado" ? 12 : 0}}>
                <label className="form-label">Forma de Pagamento</label>
                <select className="form-input" value={form.modoParcelamento}
                  onChange={e => set("modoParcelamento", e.target.value)}>
                  <option value="avista">À Vista (com vencimento)</option>
                  <option value="parcelado">Parcelado</option>
                </select>
              </div>

              {/* Boleto à vista: atalhos + campo de data */}
              {form.modoParcelamento === "avista" && (
                <div className="form-group" style={{marginBottom:0}}>
                  <label className="form-label">Vencimento <span className="form-label-req">*</span></label>
                  <div style={{display:"flex",gap:6,marginBottom:6,flexWrap:"wrap"}}>
                    {[15,30,45].map(dias => (
                      <button key={dias} type="button"
                        style={{
                          padding:"4px 12px",borderRadius:6,fontSize:11,fontWeight:600,cursor:"pointer",
                          fontFamily:"'DM Sans',sans-serif",transition:"all .13s",
                          background: form.vencimento === addDias(form.data || hojeISO(), dias)
                            ? "rgba(200,165,94,.2)" : "var(--s3)",
                          border: form.vencimento === addDias(form.data || hojeISO(), dias)
                            ? "1px solid var(--gold)" : "1px solid var(--border)",
                          color: form.vencimento === addDias(form.data || hojeISO(), dias)
                            ? "var(--gold)" : "var(--text-2)",
                        }}
                        onClick={() => set("vencimento", addDias(form.data || hojeISO(), dias))}>
                        +{dias} dias
                      </button>
                    ))}
                  </div>
                  <input type="date" className={`form-input${erros.vencimento?" err":""}`}
                    value={form.vencimento} onChange={e => set("vencimento", e.target.value)} />
                  {erros.vencimento && <div className="form-error">{erros.vencimento}</div>}
                </div>
              )}

              {/* Boleto parcelado: nº parcelas + vencimento individual de cada uma */}
              {form.modoParcelamento === "parcelado" && (
                <>
                  <div className="form-group">
                    <label className="form-label">Nº de Parcelas <span className="form-label-req">*</span></label>
                    <input type="number" min="2" max="60" className={`form-input${erros.numParcelas?" err":""}`}
                      value={form.numParcelas}
                      onChange={e => set("numParcelas", Number(e.target.value))} />
                    {erros.numParcelas && <div className="form-error">{erros.numParcelas}</div>}
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:8}}>
                    <div style={{fontSize:10,fontWeight:600,letterSpacing:".06em",textTransform:"uppercase",color:"var(--text-3)"}}>
                      Vencimento de cada parcela <span style={{color:"var(--gold)"}}>*</span>
                    </div>
                    {Array.from({ length: Number(form.numParcelas) || 0 }, (_, i) => (
                      <div key={i} style={{display:"flex",alignItems:"center",gap:10}}>
                        <span style={{
                          fontSize:11,fontWeight:600,color:"var(--text-3)",
                          minWidth:60,flexShrink:0
                        }}>Parcela {i+1}</span>
                        <div style={{flex:1}}>
                          <input type="date"
                            className={`form-input${erros[`vencParc_${i}`]?" err":""}`}
                            value={form.vencimentosParcelas?.[i] || ""}
                            onChange={e => setVencParcela(i, e.target.value)} />
                          {erros[`vencParc_${i}`] && <div className="form-error">{erros[`vencParc_${i}`]}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── Status para métodos simples (dinheiro, pix, transferência) ── */}
          {!isCartao && !isBoleto && (
            <div className="form-group">
              <label className="form-label">Status do Pagamento <span className="form-label-req">*</span></label>
              <select className="form-input" value={form.status}
                onChange={e => set("status", e.target.value)}>
                <option value="pago">Pago</option>
                <option value="pendente">Pendente</option>
              </select>
            </div>
          )}

          {/* Campos de parcelamento — apenas Cartão de Crédito (boleto tem UI própria acima) */}
          {isParcelado && isCartao && (
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Vencimento da 1ª Parcela <span className="form-label-req">*</span></label>
                <input type="date" className={`form-input${erros.vencimento?" err":""}`}
                  value={form.vencimento} onChange={e => set("vencimento", e.target.value)} />
                {erros.vencimento && <div className="form-error">{erros.vencimento}</div>}
              </div>
              <div className="form-group">
                <label className="form-label">Nº de Parcelas <span className="form-label-req">*</span></label>
                <input type="number" min="2" max="60" className={`form-input${erros.numParcelas?" err":""}`}
                  value={form.numParcelas}
                  onChange={e => set("numParcelas", Number(e.target.value))} />
                {erros.numParcelas && <div className="form-error">{erros.numParcelas}</div>}
              </div>
            </div>
          )}

          {/* Vencimento para pendente à vista — não boleto (boleto tem UI própria) e não cartão pago agora */}
          {!isParcelado && !isCartaoPagoAgora && !isBoleto && form.status === "pendente" && (
            <div className="form-group">
              <label className="form-label">Vencimento <span className="form-label-req">*</span></label>
              <input type="date" className={`form-input${erros.vencimento?" err":""}`}
                value={form.vencimento} onChange={e => set("vencimento", e.target.value)} />
              {erros.vencimento && <div className="form-error">{erros.vencimento}</div>}
            </div>
          )}

          {/* Preview parcelamento cartão */}
          {isParcelado && isCartao && form.vencimento && form.numParcelas >= 2 && valorTotal > 0 && (
            <div className="cp-parcel-info">
              <strong>{form.numParcelas}×</strong> de{" "}
              <strong>{fmtR$(valorTotal / form.numParcelas)}</strong>
              {" "}— 1ª em {fmtData(form.vencimento)}, última em {fmtData(addMeses(form.vencimento, form.numParcelas - 1))}
            </div>
          )}

          {/* Preview parcelamento boleto — resumo de valor por parcela */}
          {isBoletoParcelado && form.numParcelas >= 2 && valorTotal > 0 && (
            <div className="cp-parcel-info">
              <strong>{form.numParcelas}×</strong> de{" "}
              <strong>{fmtR$(valorTotal / form.numParcelas)}</strong>
              {" "}— informe o vencimento de cada parcela acima
            </div>
          )}

          {/* Itens */}
          <div style={{marginTop:16}}>
            <div className="cp-itens-hdr">
              <span className="cp-itens-label">Insumos Recebidos <span style={{color:"var(--gold)"}}>*</span></span>
              <button className="cp-btn-add-item" onClick={addItem}>
                <Plus size={11}/> Adicionar Item
              </button>
            </div>
            {erros.itens && <div className="form-error" style={{marginBottom:8}}>{erros.itens}</div>}

            {itens.map((it, idx) => (
              <div key={idx} className="cp-item-row">
                <div>
                  {/* Busca por código de barras */}
                  <div className="barcode-input-wrap" style={{marginBottom:6}}>
                    <span className="barcode-input-icon"><Barcode size={13}/></span>
                    <input
                      className="form-input barcode-input-field"
                      placeholder="Cód. de barras..."
                      autoComplete="off"
                      spellCheck="false"
                      style={{fontSize:11,padding:"6px 8px 6px 30px"}}
                      onKeyDown={e => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const cod = e.target.value.trim();
                          if (!cod) return;
                          const ins = insumos.find(i => i.codigoBarras === cod && i.ativo !== false);
                          if (ins) {
                            setItem(idx, "insumoId", ins.id);
                            e.target.value = "";
                          } else {
                            e.target.style.borderColor = "var(--red)";
                            setTimeout(() => { e.target.style.borderColor = ""; }, 1500);
                          }
                        }
                      }}
                      onChange={e => {
                        /* Busca em tempo real ao digitar (leitores que não disparam Enter) */
                        const cod = e.target.value.trim();
                        const ins = insumos.find(i => i.codigoBarras === cod && i.ativo !== false);
                        if (ins) {
                          setItem(idx, "insumoId", ins.id);
                          e.target.value = "";
                        }
                      }}
                    />
                  </div>
                  <select className={`form-input${erros[`item_ins_${idx}`]?" err":""}`}
                    value={it.insumoId} onChange={e => setItem(idx, "insumoId", e.target.value)}>
                    <option value="">Insumo...</option>
                    {insumos.filter(i => i.ativo !== false).map(i =>
                      <option key={i.id} value={i.id}>{i.nome} ({i.unidade})</option>
                    )}
                  </select>
                  {erros[`item_ins_${idx}`] && <div className="form-error">{erros[`item_ins_${idx}`]}</div>}
                </div>
                <div>
                  <input className={`form-input${erros[`item_qtd_${idx}`]?" err":""}`}
                    placeholder="Qtd" inputMode="decimal" value={it.quantidade}
                    onChange={e => setItem(idx, "quantidade", e.target.value)} />
                </div>
                <div>
                  <input className={`form-input${erros[`item_val_${idx}`]?" err":""}`}
                    placeholder="R$ unit." inputMode="decimal" value={it.valorUnitario}
                    onChange={e => setItem(idx, "valorUnitario", e.target.value)} />
                </div>
                <div className="cp-item-subtotal">{fmtR$(calcSubtotal(it))}</div>
                <button className="cp-btn-rem-item" onClick={() => remItem(idx)}>
  <X size={11} color="rgba(255,255,255,0.8)" strokeWidth={2.5}/>
</button>
               
              </div>
            ))}

            <div className="cp-total-row">
              <span className="cp-total-label">Total da Compra:</span>
              <span className="cp-total-val">{fmtR$(valorTotal)}</span>
            </div>
          </div>

          {/* Observação */}
          <div className="form-group" style={{marginTop:14,marginBottom:0}}>
            <label className="form-label">Observação</label>
            <textarea className="form-textarea" placeholder="Informações adicionais..."
              value={form.observacao} onChange={e => set("observacao", e.target.value)} />
          </div>

          {/* Info DRE — apenas em criação */}
          {!isEdit && valorTotal > 0 && (
            <div className={`cp-dre-info${(!isCartaoPagoAgora && form.status !== "pago") || isParcelado ? " pendente" : ""}`}
              style={{marginTop:14}}>
              <CheckCircle size={12}/>
              <span>{dreInfoMsg}</span>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={handleSalvar} disabled={salvando}>
            {salvando ? "Salvando..." : isEdit ? "Salvar Alterações" : "Registrar Compra"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODAL: Confirmar Cancelamento de Compra
   ═══════════════════════════════════════════════════ */
function ModalCancelarCompra({ compra, uid, nomeFornecedor, onClose }) {
  const [cancelando, setCancelando] = useState(false);

  const handleCancelar = async () => {
    setCancelando(true);
    try {
      const now   = new Date().toISOString();
      const batch = writeBatch(db);

      /* 1 — Marca a compra como cancelada */
      batch.update(
        doc(collection(db, "users", uid, "compras"), compra.id),
        { status: "cancelado", atualizadoEm: now }
      );

      /* 2 — Cancela todas as despesas vinculadas (parcelas inclusive).
             Despesas já pagas NÃO são revertidas — o dinheiro já saiu
             e o DRE deve continuar refletindo o custo realizado. */
      const despesasSnap = await getDocs(
        query(
          collection(db, "users", uid, "despesas"),
          where("origem",       "==", "compra"),
          where("referenciaId", "==", compra.id)
        )
      );

      let canceladas = 0;
      despesasSnap.forEach(d => {
        if (d.data().status !== "pago") {
          batch.update(d.ref, { status: "cancelado", atualizadoEm: now });
          canceladas++;
        }
      });

      await batch.commit();

      await logAction({
        tenantUid:   uid,
        nomeUsuario: "",
        cargo:       "",
        acao:        LOG_ACAO.CANCELAR ?? "cancelar",
        modulo:      LOG_MODULO.COMPRAS,
        descricao:   `Cancelou compra ${compra.id} — ${canceladas} despesa(s) pendente(s) cancelada(s)`,
      });

      onClose();
    } catch (err) {
      fsError(err, "Compras:cancelarCompra");
      alert("Erro ao cancelar. Tente novamente.");
    } finally {
      setCancelando(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-sm">
        <div className="modal-header">
          <div className="modal-title">Cancelar Compra</div>
          <button className="modal-close" onClick={onClose}><X size={14} color="var(--text-2)"/></button>
        </div>
        <div className="confirm-body">
          <div className="confirm-icon">🚫</div>
          <p><strong>Cancelar compra de {nomeFornecedor || "—"}?</strong></p>
          <p style={{fontSize:12,marginTop:8,color:"var(--text-3)"}}>
            A compra será marcada como cancelada. As movimentações de estoque
            já registradas <strong style={{color:"var(--text)"}}>não</strong> serão revertidas automaticamente.
          </p>
          <p style={{marginTop:8,fontSize:12}}>Esta ação pode ser desfeita editando o status da compra.</p>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Voltar</button>
          <button className="btn-danger" onClick={handleCancelar} disabled={cancelando}>
            {cancelando ? "Cancelando..." : "Confirmar Cancelamento"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODAL: Detalhes da Compra
   ═══════════════════════════════════════════════════ */
function ModalDetalheCompra({ compra, fornecedores, onClose }) {
  const nomeForncedor = getNomeFornecedor(compra, fornecedores);
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div className="modal-header">
          <div>
            <div className="modal-title">Detalhes da Compra</div>
            <div className="modal-sub">{nomeForncedor} — {fmtData(compra.data)}</div>
          </div>
          <button className="modal-close" onClick={onClose}><X size={14} color="var(--text-2)"/></button>
        </div>
        <div className="modal-body">
          <div className="cp-detalhe-section">
            <div className="cp-detalhe-title">Informações</div>
            <div className="cp-detalhe-row"><span>Fornecedor</span><strong>{nomeForncedor}</strong></div>
            <div className="cp-detalhe-row"><span>Data</span><strong>{fmtData(compra.data)}</strong></div>
            <div className="cp-detalhe-row"><span>Status</span><StatusBadgeCompra status={compra.status}/></div>
            <div className="cp-detalhe-row"><span>Método</span><strong>{fmtMetodoPag(compra.metodoPagamento)}</strong></div>
            {compra.parcelado && <div className="cp-detalhe-row"><span>Parcelas</span><strong>{compra.numParcelas}×</strong></div>}
            {compra.vencimento && <div className="cp-detalhe-row"><span>Vencimento</span><strong>{fmtData(compra.vencimento)}</strong></div>}
            {compra.observacao && <div className="cp-detalhe-row"><span>Obs.</span><span style={{textAlign:"right",maxWidth:"60%"}}>{compra.observacao}</span></div>}
          </div>

          <div className="cp-detalhe-section">
            <div className="cp-detalhe-title">Insumos</div>
            <div className="cp-itens-det-row cp-itens-det-head">
              <span>Insumo</span><span>Qtd</span><span>Unit.</span><span>Subtotal</span>
            </div>
            {(compra.itens || []).map((it, i) => (
              <div key={i} className="cp-itens-det-row">
                <span style={{color:"var(--text)"}}>{it.insumoNome}</span>
                <span>{it.quantidade} {it.unidade}</span>
                <span>{fmtR$(it.valorUnitario)}</span>
                <span style={{color:"var(--gold)",fontWeight:600}}>{fmtR$(it.subtotal)}</span>
              </div>
            ))}
          </div>

          <div style={{display:"flex",justifyContent:"flex-end",borderTop:"1px solid var(--border)",paddingTop:12}}>
            <span style={{fontFamily:"'Sora',sans-serif",fontSize:18,fontWeight:700,color:"var(--gold)"}}>
              {fmtR$(compra.valorTotal)}
            </span>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODAL: Novo / Editar Insumo
   ═══════════════════════════════════════════════════ */
function ModalInsumo({ insumo, uid, onClose, onSaved }) {
  const isEdit = !!insumo;

  const [form, setForm] = useState({
    nome:          insumo?.nome          || "",
    unidade:       insumo?.unidade       || "un",
    categoria:     insumo?.categoria     || "",
    estoqueMinimo: insumo?.estoqueMinimo != null ? String(insumo.estoqueMinimo) : "0",
    ativo:         insumo?.ativo !== false,
    codigoBarras:  insumo?.codigoBarras  || "",
  });
  const [erros,    setErros]    = useState({});
  const [salvando, setSalvando] = useState(false);

  const set = (campo, valor) => {
    setForm(f => ({ ...f, [campo]: valor }));
    setErros(e => ({ ...e, [campo]: "" }));
  };

  const validar = () => {
    const e = {};
    if (!form.nome.trim())  e.nome    = "Nome é obrigatório.";
    if (!form.unidade)      e.unidade = "Selecione a unidade.";
    if (parseBRL(form.estoqueMinimo) < 0) e.estoqueMinimo = "Não pode ser negativo.";
    setErros(e);
    return Object.keys(e).length === 0;
  };

  const handleSalvar = async () => {
    if (!validar()) return;
    setSalvando(true);
    try {
      const now  = new Date().toISOString();
      const dados = {
        nome:          form.nome.trim(),
        unidade:       form.unidade,
        categoria:     form.categoria.trim(),
        estoqueMinimo: parseBRL(form.estoqueMinimo),
        ativo:         form.ativo,
        codigoBarras:  form.codigoBarras.trim(),
        atualizadoEm:  now,
      };
      if (isEdit) {
        await updateDoc(doc(collection(db, "users", uid, "insumos"), insumo.id), dados);
      } else {
        const ref = doc(collection(db, "users", uid, "insumos"));
        const batch = writeBatch(db);
        batch.set(ref, { ...dados, criadoEm: now });
        await batch.commit();
      }
      onSaved();
      onClose();
    } catch (err) {
      fsError(err, "Compras:salvarInsumo");
      alert("Erro ao salvar insumo. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-sm">
        <div className="modal-header">
          <div>
            <div className="modal-title">{isEdit ? "Editar Insumo" : "Novo Insumo"}</div>
            <div className="modal-sub">Materiais e ingredientes utilizados</div>
          </div>
          <button className="modal-close" onClick={onClose}><X size={14} color="var(--text-2)"/></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label">Nome <span className="form-label-req">*</span></label>
            <input className={`form-input${erros.nome?" err":""}`} placeholder="Ex: Farinha de trigo"
              value={form.nome} onChange={e => set("nome", e.target.value)} />
            {erros.nome && <div className="form-error">{erros.nome}</div>}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Unidade <span className="form-label-req">*</span></label>
              <select className={`form-input${erros.unidade?" err":""}`}
                value={form.unidade} onChange={e => set("unidade", e.target.value)}>
                {UNIDADES.map(u => <option key={u} value={u}>{u}</option>)}
              </select>
              {erros.unidade && <div className="form-error">{erros.unidade}</div>}
            </div>
            <div className="form-group">
              <label className="form-label">Estoque Mínimo</label>
              <input className={`form-input${erros.estoqueMinimo?" err":""}`}
                placeholder="0" inputMode="decimal"
                value={form.estoqueMinimo} onChange={e => set("estoqueMinimo", e.target.value)} />
              {erros.estoqueMinimo && <div className="form-error">{erros.estoqueMinimo}</div>}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Categoria</label>
            <input className="form-input" placeholder="Ex: Matéria-prima, Embalagem..."
              value={form.categoria} onChange={e => set("categoria", e.target.value)} />
          </div>

          <div className="form-group">
            <label className="form-label">Código de Barras <span style={{color:"var(--text-3)",fontWeight:400}}>(opcional — EAN-13, QR etc.)</span></label>
            <div className="barcode-input-wrap">
              <span className="barcode-input-icon"><Barcode size={14}/></span>
              <input
                className="form-input barcode-input-field"
                value={form.codigoBarras}
                onChange={e => set("codigoBarras", e.target.value)}
                placeholder="Leia com o leitor USB ou digite manualmente"
                autoComplete="off"
                spellCheck="false"
                onKeyDown={e => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    const inputs = Array.from(e.target.closest(".modal-box")?.querySelectorAll("input, select, textarea") || []);
                    const idx = inputs.indexOf(e.target);
                    if (idx >= 0 && inputs[idx + 1]) inputs[idx + 1].focus();
                  }
                }}
              />
            </div>
            <div className="form-error" style={{color:"var(--text-3)",marginTop:4,fontSize:11}}>Compatível com leitor USB. Pressione Enter para avançar.</div>
          </div>

          <div className="form-group" style={{marginBottom:0}}>
            <label className="form-label">Status</label>
            <div style={{display:"flex",alignItems:"center",gap:10,padding:"8px 0"}}>
              <Toggle checked={form.ativo} onChange={v => set("ativo", v)}/>
              <span style={{fontSize:13,color:form.ativo?"var(--green)":"var(--text-3)"}}>
                {form.ativo ? "Ativo" : "Inativo"}
              </span>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={handleSalvar} disabled={salvando}>
            {salvando ? "Salvando..." : isEdit ? "Salvar Alterações" : "Criar Insumo"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODAL: Nova Movimentação Manual
   ═══════════════════════════════════════════════════ */
function ModalMovimentacao({ insumos, uid, onClose, onSaved }) {
  const [form, setForm] = useState({
    insumoId:   "",
    tipo:       "saida",
    quantidade: "",
    motivo:     "uso_interno",
    data:       hojeISO(),
    observacao: "",
  });
  const [erros,    setErros]    = useState({});
  const [salvando, setSalvando] = useState(false);

  const set = (campo, valor) => {
    setForm(f => ({ ...f, [campo]: valor }));
    setErros(e => ({ ...e, [campo]: "" }));
  };

  const validar = () => {
    const e = {};
    if (!form.insumoId)                 e.insumoId   = "Selecione o insumo.";
    if (parseBRL(form.quantidade) <= 0) e.quantidade = "Quantidade inválida.";
    setErros(e);
    return Object.keys(e).length === 0;
  };

  const handleSalvar = async () => {
    if (!validar()) return;
    setSalvando(true);
    try {
      const ins = insumos.find(i => i.id === form.insumoId);
      const now = new Date().toISOString();
      const ref = doc(collection(db, "users", uid, "movimentacoes"));
      const batch = writeBatch(db);
      batch.set(ref, {
        insumoId:   form.insumoId,
        insumoNome: ins?.nome || "",
        tipo:       form.tipo,
        quantidade: parseBRL(form.quantidade),
        unidade:    ins?.unidade || "",
        motivo:     form.motivo,
        data:       form.data,
        observacao: form.observacao.trim(),
        criadoEm:   now,
      });
      await batch.commit();
      onSaved();
      onClose();
    } catch (err) {
      fsError(err, "Compras:movimentacao");
      alert("Erro ao registrar movimentação. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-sm">
        <div className="modal-header">
          <div>
            <div className="modal-title">Registrar Movimentação</div>
            <div className="modal-sub">Saída, ajuste ou perda de estoque</div>
          </div>
          <button className="modal-close" onClick={onClose}><X size={14} color="var(--text-2)"/></button>
        </div>
        <div className="modal-body">
          <div className="form-group">
            <label className="form-label">Insumo <span className="form-label-req">*</span></label>
            <select className={`form-input${erros.insumoId?" err":""}`}
              value={form.insumoId} onChange={e => set("insumoId", e.target.value)}>
              <option value="">Selecione...</option>
              {insumos.filter(i => i.ativo !== false).map(i =>
                <option key={i.id} value={i.id}>{i.nome} ({i.unidade})</option>
              )}
            </select>
            {erros.insumoId && <div className="form-error">{erros.insumoId}</div>}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Tipo</label>
              <select className="form-input" value={form.tipo}
                onChange={e => set("tipo", e.target.value)}>
                <option value="saida">Saída</option>
                <option value="entrada">Entrada (ajuste)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Quantidade <span className="form-label-req">*</span></label>
              <input className={`form-input${erros.quantidade?" err":""}`}
                placeholder="0" inputMode="decimal"
                value={form.quantidade} onChange={e => set("quantidade", e.target.value)} />
              {erros.quantidade && <div className="form-error">{erros.quantidade}</div>}
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Motivo</label>
            <select className="form-input" value={form.motivo}
              onChange={e => set("motivo", e.target.value)}>
              {MOTIVOS_SAIDA.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Data</label>
            <input type="date" className="form-input"
              value={form.data} onChange={e => set("data", e.target.value)} />
          </div>

          <div className="form-group" style={{marginBottom:0}}>
            <label className="form-label">Observação</label>
            <textarea className="form-textarea" placeholder="Detalhe opcional..."
              value={form.observacao} onChange={e => set("observacao", e.target.value)} />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-primary" onClick={handleSalvar} disabled={salvando}>
            {salvando ? "Salvando..." : "Registrar"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODAL: Confirmar Exclusão genérico
   ═══════════════════════════════════════════════════ */
function ModalConfirmDelete({ titulo, subtitulo, onConfirm, onClose }) {
  const [excluindo, setExcluindo] = useState(false);
  const handle = async () => { setExcluindo(true); await onConfirm(); setExcluindo(false); };
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-sm">
        <div className="modal-header">
          <div className="modal-title">Confirmar Exclusão</div>
          <button className="modal-close" onClick={onClose}><X size={14} color="var(--text-2)"/></button>
        </div>
        <div className="confirm-body">
          <div className="confirm-icon">🗑️</div>
          <p><strong>{titulo}</strong></p>
          {subtitulo && <p style={{fontSize:12,marginTop:6}}>{subtitulo}</p>}
          <p style={{marginTop:8}}>Esta ação não pode ser desfeita.</p>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-danger" onClick={handle} disabled={excluindo}>
            {excluindo ? "Excluindo..." : "Confirmar Exclusão"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   TAB: Compras
   ═══════════════════════════════════════════════════ */
function TabCompras({ uid, compras, fornecedores, insumos, podeCriarV, podeEditarV, podeExcluirV, nomeUsuario, cargo }) {
  const [search,       setSearch]       = useState("");
  const [filtroStatus, setFiltroStatus] = useState("Todos");
  const [modalNova,    setModalNova]    = useState(false);
  const [editando,     setEditando]     = useState(null);
  const [detalhes,     setDetalhes]     = useState(null);
  const [deletando,    setDeletando]    = useState(null);
  const [cancelando,   setCancelando]   = useState(null);

  useEffect(() => {
    if (!podeCriarV) return;
    const handler = (e) => {
      if (e.key === "n" || e.key === "N") {
        const tag = document.activeElement?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        e.preventDefault();
        setModalNova(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [podeCriarV]);

  const filtradas = useMemo(() => {
    const q = search.trim().toLowerCase();
    return compras.filter(c => {
      const passaStatus = filtroStatus === "Todos" || c.status === filtroStatus;
      const nomeResolvido = getNomeFornecedor(c, fornecedores).toLowerCase();
      const passaBusca  = !q || nomeResolvido.includes(q);
      return passaStatus && passaBusca;
    }).sort((a,b) => String(b.data).localeCompare(String(a.data)));
  }, [compras, fornecedores, search, filtroStatus]);

  const handleDeletar = async () => {
    if (!deletando) return;
    try {
      await deleteDoc(doc(collection(db, "users", uid, "compras"), deletando.id));
      await logAction({ tenantUid: uid, nomeUsuario, cargo, acao: LOG_ACAO.EXCLUIR, modulo: LOG_MODULO.COMPRAS, descricao: `Excluiu Compra de ${getNomeFornecedor(deletando, fornecedores)}` });
      setDeletando(null);
    } catch (err) {
      fsError(err, "Compras:excluirCompra");
      alert("Erro ao excluir compra. Tente novamente.");
    }
  };

  return (
    <>
      {/* Topbar */}
      <div className="cp-topbar">
        <div className="cp-topbar-title">
          <h2>Compras</h2>
          <p>Histórico de compras e pagamentos</p>
        </div>
        <div className="cp-search">
          <Search size={12} color="var(--text-3)"/>
          <input placeholder="Buscar fornecedor..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <div className="cp-filter-group">
          {["Todos", "pago", "pendente", "cancelado"].map(f => (
            <button key={f} className={`cp-filter-btn${filtroStatus===f?" active":""}`}
              onClick={() => setFiltroStatus(f)}>
              {f === "Todos" ? "Todos" : STATUS_COMPRA.find(s=>s.value===f)?.label || f}
            </button>
          ))}
        </div>
        {podeCriarV && (
          <button className="cp-btn-new" onClick={() => setModalNova(true)} title="Atalho: N">
            <Plus size={14} /> <span><u>N</u>ova Compra</span>
          </button>
        )}
      </div>

      <div className="ag-content">
        <div className="cp-table-wrap">
          <div className="cp-table-hdr">
            <span className="cp-table-hdr-title">Compras Registradas</span>
            <span className="cp-count-badge">{filtradas.length}</span>
          </div>

          {/* Cabeçalho */}
          <div className="cp-row-compra cp-row-head">
            <span>Data</span><span>Fornecedor</span><span>Itens</span>
            <span>Total</span><span>Status</span><span>Método</span>
            <span style={{textAlign:"right"}}>Ações</span>
          </div>

          {filtradas.length === 0 ? (
            <div className="cp-empty">
              {compras.length === 0 ? "Nenhuma compra registrada ainda." : "Nenhum resultado para o filtro."}
            </div>
          ) : filtradas.map(c => (
            <div key={c.id} className="cp-row-compra">
              <span>{fmtData(c.data)}</span>
              <span style={{color:"var(--text)",fontWeight:500}}>{getNomeFornecedor(c, fornecedores)}</span>
              <span style={{color:"var(--text-3)"}}>{c.itens?.length || 0} item{c.itens?.length !== 1 ? "s":""}</span>
              <span style={{fontFamily:"'Sora',sans-serif",fontWeight:600,color:"var(--gold)"}}>{fmtR$(c.valorTotal)}</span>
              <StatusBadgeCompra status={c.status}/>
              <span style={{color:"var(--text-3)"}}>
                {fmtMetodoPag(c.metodoPagamento)}
                {c.parcelado && c.numParcelas > 1 && (
                  <span style={{marginLeft:4,fontSize:10,color:"var(--text-3)"}}>({c.numParcelas}×)</span>
                )}
              </span>
              <div className="cp-row-actions">
                <button className="btn-icon btn-icon-view" title="Detalhes"
                  onClick={() => setDetalhes(c)}><Eye size={12}/></button>
                {podeEditarV && c.status !== "cancelado" && (
                  <button className="btn-icon btn-icon-edit" title="Editar"
                    onClick={() => setEditando(c)}><Edit2 size={12}/></button>
                )}
                {podeEditarV && c.status !== "cancelado" && (
                  <button className="btn-icon btn-icon-cancel" title="Cancelar Compra"
                    onClick={() => setCancelando(c)}><Ban size={12}/></button>
                )}
                {podeExcluirV && (
                  <button className="btn-icon btn-icon-del" title="Excluir"
                    onClick={() => setDeletando(c)}><Trash2 size={12}/></button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modais */}
      {modalNova && (
        <ModalNovaCompra uid={uid} fornecedores={fornecedores} insumos={insumos}
          nomeUsuario={nomeUsuario} cargo={cargo}
          onClose={() => setModalNova(false)} onSaved={() => {}} />
      )}
      {editando && podeEditarV && (
        <ModalNovaCompra uid={uid} compra={editando} fornecedores={fornecedores} insumos={insumos}
          nomeUsuario={nomeUsuario} cargo={cargo}
          onClose={() => setEditando(null)} onSaved={() => {}} />
      )}
      {detalhes && (
        <ModalDetalheCompra compra={detalhes} fornecedores={fornecedores} onClose={() => setDetalhes(null)} />
      )}
      {cancelando && podeEditarV && (
        <ModalCancelarCompra compra={cancelando} uid={uid}
          nomeFornecedor={getNomeFornecedor(cancelando, fornecedores)}
          onClose={() => setCancelando(null)} />
      )}
      {deletando && podeExcluirV && (
        <ModalConfirmDelete
          titulo={`Excluir compra de ${getNomeFornecedor(deletando, fornecedores)}`}
          subtitulo="As movimentações de estoque desta compra NÃO serão revertidas automaticamente."
          onConfirm={handleDeletar} onClose={() => setDeletando(null)} />
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════════
   TAB: Insumos
   ═══════════════════════════════════════════════════ */
function TabInsumos({ uid, insumos, isPro, podeCriarV, podeEditarV, podeExcluirV }) {
  const [search,    setSearch]    = useState("");
  const [modalNovo, setModalNovo] = useState(false);
  const [editando,  setEditando]  = useState(null);
  const [deletando, setDeletando] = useState(null);

  const limiteAtingido = !isPro && insumos.length >= LIMITE_FREE_INSUMOS;

  const filtrados = useMemo(() => {
    const q = search.trim().toLowerCase();
    return insumos
      .filter(i => !q || i.nome?.toLowerCase().includes(q) || i.categoria?.toLowerCase().includes(q) || i.codigoBarras?.toLowerCase().includes(q))
      .sort((a,b) => (a.nome||"").localeCompare(b.nome||"", "pt-BR"));
  }, [insumos, search]);

  const handleDeletar = async () => {
    if (!deletando) return;
    try {
      await deleteDoc(doc(collection(db, "users", uid, "insumos"), deletando.id));
      setDeletando(null);
    } catch (err) {
      fsError(err, "Compras:excluirInsumo");
      alert("Erro ao excluir insumo. Tente novamente.");
    }
  };

  const handleToggleAtivo = async (insumo) => {
    try {
      await updateDoc(doc(collection(db, "users", uid, "insumos"), insumo.id), {
        ativo:        !insumo.ativo,
        atualizadoEm: new Date().toISOString(),
      });
    } catch (err) {
      fsError(err, "Compras:statusInsumo");
      alert("Erro ao atualizar status. Tente novamente.");
    }
  };

  return (
    <>
      <div className="cp-topbar">
        <div className="cp-topbar-title">
          <h2>Insumos</h2>
          <p>Materiais e ingredientes cadastrados</p>
        </div>
        <div className="cp-search">
          <Search size={12} color="var(--text-3)"/>
          <input placeholder="Buscar insumo..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        {podeCriarV && (
          <button className="cp-btn-new"
            onClick={() => { if (limiteAtingido) return; setModalNovo(true); }}
            style={limiteAtingido ? {opacity:.5,cursor:"not-allowed"} : {}}>
            <Plus size={14}/> Novo Insumo
          </button>
        )}
      </div>

      {limiteAtingido && (
        <div style={{padding:"0 22px 12px"}}>
          <BannerLimite
            mensagem={`Você atingiu o limite de ${LIMITE_FREE_INSUMOS} insumos no plano gratuito.`}
            recurso="insumos" />
        </div>
      )}

      <div className="ag-content">
        <div className="cp-table-wrap">
          <div className="cp-table-hdr">
            <span className="cp-table-hdr-title">Insumos Cadastrados</span>
            <span className="cp-count-badge">{insumos.length}{!isPro ? `/${LIMITE_FREE_INSUMOS}`:""}</span>
          </div>

          <div className="cp-row-insumo cp-row-head">
            <span>Nome</span><span>Unid.</span><span>Categoria</span>
            <span>Est. Mín.</span><span>Status</span><span style={{textAlign:"right"}}>Ações</span>
          </div>

          {filtrados.length === 0 ? (
            <div className="cp-empty">
              {insumos.length === 0 ? "Nenhum insumo cadastrado ainda." : "Nenhum resultado para a busca."}
            </div>
          ) : filtrados.map(ins => (
            <div key={ins.id} className="cp-row-insumo">
              <span style={{color:"var(--text)",fontWeight:500}}>
                {ins.nome}
                {ins.codigoBarras && (
                  <span style={{display:"flex",alignItems:"center",gap:4,marginTop:2}}>
                    <Barcode size={10} color="var(--text-3)"/>
                    <span style={{fontSize:10,color:"var(--text-3)",fontFamily:"monospace"}}>{ins.codigoBarras}</span>
                  </span>
                )}
              </span>
              <span>{ins.unidade}</span>
              <span style={{color:"var(--text-3)"}}>{ins.categoria || "—"}</span>
              <span>{ins.estoqueMinimo ?? 0}</span>
              <span>
                <Toggle checked={ins.ativo !== false} onChange={() => handleToggleAtivo(ins)} />
              </span>
              <div className="cp-row-actions">
                {podeEditarV  && <button className="btn-icon btn-icon-edit" title="Editar"   onClick={() => setEditando(ins)}><Edit2 size={12}/></button>}
                {podeExcluirV && <button className="btn-icon btn-icon-del"  title="Excluir"  onClick={() => setDeletando(ins)}><Trash2 size={12}/></button>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {modalNovo && podeCriarV  && <ModalInsumo uid={uid} onClose={() => setModalNovo(false)} onSaved={() => {}} />}
      {editando  && podeEditarV  && <ModalInsumo uid={uid} insumo={editando} onClose={() => setEditando(null)} onSaved={() => {}} />}
      {deletando && podeExcluirV && <ModalConfirmDelete
        titulo={`Excluir insumo "${deletando.nome}"`}
        subtitulo="O histórico de movimentações deste insumo será mantido, mas o insumo não poderá ser selecionado em novas compras."
        onConfirm={handleDeletar} onClose={() => setDeletando(null)} />}
    </>
  );
}

/* ═══════════════════════════════════════════════════
   TAB: Estoque
   ═══════════════════════════════════════════════════ */
function TabEstoque({ uid, insumos, movimentacoes, estoquePorInsumo }) {
  const [filtroInsumo, setFiltroInsumo] = useState("");
  const [modalMov,     setModalMov]     = useState(false);

  const movFiltradas = useMemo(() => {
    return [...movimentacoes]
      .filter(m => !filtroInsumo || m.insumoId === filtroInsumo)
      .sort((a, b) => String(b.data || b.criadoEm).localeCompare(String(a.data || a.criadoEm)))
      .slice(0, 100);
  }, [movimentacoes, filtroInsumo]);

  const alertas = estoquePorInsumo.filter(e => e.alerta && e.ativo);

  return (
    <>
      <div className="cp-topbar">
        <div className="cp-topbar-title">
          <h2>Estoque</h2>
          <p>Saldo atual calculado pelas movimentações</p>
        </div>
        {alertas.length > 0 && (
          <div style={{display:"flex",alignItems:"center",gap:6,
            background:"var(--red-d)",border:"1px solid rgba(224,82,82,.25)",
            borderRadius:8,padding:"6px 12px"}}>
            <AlertTriangle size={13} color="var(--red)"/>
            <span style={{fontSize:12,color:"var(--red)",fontWeight:600}}>
              {alertas.length} insumo{alertas.length>1?"s":""} abaixo do mínimo
            </span>
          </div>
        )}
        <button className="cp-btn-new" onClick={() => setModalMov(true)}>
          <Plus size={14}/> Registrar Movimentação
        </button>
      </div>

      <div className="ag-content">
        {/* Cards de estoque */}
        {estoquePorInsumo.length === 0 ? (
          <div style={{textAlign:"center",padding:"40px 20px",color:"var(--text-3)",fontSize:13}}>
            Cadastre insumos e registre compras para visualizar o estoque.
          </div>
        ) : (
          <div className="cp-estoque-grid">
            {estoquePorInsumo.filter(e => e.ativo).map(e => (
              <div key={e.insumoId} className={`cp-estoque-card${e.alerta?" alerta":" ok"}`}>
                {e.alerta && (
                  <div className="cp-estoque-alert-tag">
                    <AlertTriangle size={9}/> Baixo
                  </div>
                )}
                <div className="cp-estoque-nome" title={e.nome}>{e.nome}</div>
                <div>
                  <span className={`cp-estoque-val${e.alerta?" alerta":" ok"}`}>{e.atual}</span>
                  <span className="cp-estoque-unid">{e.unidade}</span>
                </div>
                <div className="cp-estoque-min">Mínimo: {e.minimo} {e.unidade}</div>
                {e.categoria && <div style={{fontSize:10,color:"var(--text-3)",marginTop:4}}>{e.categoria}</div>}
              </div>
            ))}
          </div>
        )}

        {/* Histórico de movimentações */}
        <div className="cp-table-wrap">
          <div className="cp-table-hdr">
            <span className="cp-table-hdr-title">Histórico de Movimentações</span>
            <select className="form-input" style={{width:"auto",padding:"4px 10px",fontSize:11}}
              value={filtroInsumo} onChange={e => setFiltroInsumo(e.target.value)}>
              <option value="">Todos os insumos</option>
              {insumos.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
            </select>
          </div>

          <div className="cp-row-mov cp-row-head">
            <span>Data</span><span>Insumo</span><span>Tipo</span>
            <span>Qtd</span><span>Motivo</span><span>Observação</span>
          </div>

          {movFiltradas.length === 0 ? (
            <div className="cp-empty">Nenhuma movimentação encontrada.</div>
          ) : movFiltradas.map(m => (
            <div key={m.id} className="cp-row-mov">
              <span>{fmtData(m.data)}</span>
              <span style={{color:"var(--text)",fontWeight:500}}>{m.insumoNome}</span>
              <span>
                {m.tipo === "entrada"
                  ? <span className="sb sb-entrada"><ArrowDown size={9}/> Entrada</span>
                  : <span className="sb sb-saida"><ArrowUp size={9}/> Saída</span>
                }
              </span>
              <span style={{fontWeight:600,color:"var(--text)"}}>{m.quantidade} {m.unidade}</span>
              <span style={{color:"var(--text-3)"}}>{MOTIVOS_SAIDA.find(mt=>mt.value===m.motivo)?.label || m.motivo || "compra"}</span>
              <span style={{color:"var(--text-3)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{m.observacao || "—"}</span>
            </div>
          ))}
        </div>
      </div>

      {modalMov && <ModalMovimentacao uid={uid} insumos={insumos}
        onClose={() => setModalMov(false)} onSaved={() => {}} />}
    </>
  );
}

/* ═══════════════════════════════════════════════════
   COMPONENTE PRINCIPAL: Compras
   ═══════════════════════════════════════════════════ */
export default function Compras() {
  const [tab,  setTab]  = useState("compras");

  const { tenantUid, cargo, nomeUsuario, podeCriar, podeEditar, podeExcluir } = useAuth();
  const uid = tenantUid;

  const podeCriarV   = podeCriar("compras");
  const podeEditarV  = podeEditar("compras");
  const podeExcluirV = podeExcluir("compras");

  const { isPro, ativo: licAtivo, loadingLicenca } = useLicenca(uid);

  const { compras, insumos, movimentacoes, loading, estoquePorInsumo, insumosAbaixoMinimo } = useComprasData(uid);

  const [fornecedores, setFornecedores] = useState([]);
  useEffect(() => {
    if (!uid) return;
    const unsub = onSnapshot(
      collection(db, "users", uid, "fornecedores"),
      snap => setFornecedores(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
      fsSnapshotError("Compras:fornecedores")
    );
    return unsub;
  }, [uid]);

  if (!uid || loadingLicenca) return <div className="cp-loading">Carregando...</div>;
  if (loading)                return <div className="cp-loading">Carregando módulo de compras...</div>;

  const TABS = [
    { id:"compras",  label:"Compras",  icon:<ShoppingCart size={14}/>, count: compras.length },
    { id:"insumos",  label:"Insumos",  icon:<Package      size={14}/>, count: insumos.length },
    { id:"estoque",  label:"Estoque",  icon:<Layers       size={14}/>, count: insumosAbaixoMinimo > 0 ? `${insumosAbaixoMinimo} ⚠` : null },
  ];

  return (
    <>
      <style>{CSS}</style>

      <div className="cp-tabs">
        {TABS.map(t => (
          <button key={t.id} className={`cp-tab${tab===t.id?" active":""}`} onClick={() => setTab(t.id)}>
            {t.icon} {t.label}
            {t.count != null && <span className="cp-tab-badge">{t.count}</span>}
          </button>
        ))}
      </div>

      {tab === "compras" && (
        <TabCompras uid={uid} compras={compras} fornecedores={fornecedores} insumos={insumos}
          podeCriarV={podeCriarV} podeEditarV={podeEditarV} podeExcluirV={podeExcluirV}
          nomeUsuario={nomeUsuario} cargo={cargo} />
      )}
      {tab === "insumos" && (
        <TabInsumos uid={uid} insumos={insumos} isPro={isPro && licAtivo}
          podeCriarV={podeCriarV} podeEditarV={podeEditarV} podeExcluirV={podeExcluirV}
          nomeUsuario={nomeUsuario} cargo={cargo} />
      )}
      {tab === "estoque" && (
        <TabEstoque uid={uid} insumos={insumos} movimentacoes={movimentacoes} estoquePorInsumo={estoquePorInsumo} />
      )}
    </>
  );
}
