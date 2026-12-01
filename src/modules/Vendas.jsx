/* ═══════════════════════════════════════════════════
   ASSENT v2.0 — Vendas.jsx
   Estrutura Firestore:
     users/{uid}/vendas/{id}        → cada venda
     users/{uid}/produtos/{id}      → estoque (qtd atualizado)
     users/{uid}/servicos/{id}      → serviços
     users/{uid}                    → vendaIdCnt (contador)
   ═══════════════════════════════════════════════════ */

import { useState, useEffect, useContext, useMemo, useRef, useCallback } from "react";
import {
  Search, Plus, Edit2, Trash2, X, Printer,
  ShoppingCart, Package, ChevronDown, ChevronUp,
  Download, Copy, Filter, Calendar, Ban, ChevronsUpDown, Barcode,
  QrCode, CheckCircle, AlertCircle, UtensilsCrossed,
} from "lucide-react";

import AuthContext from "../contexts/AuthContext";
import { logAction, LOG_ACAO, LOG_MODULO } from "../lib/logAction";
import { db, auth } from "../lib/firebase";
import { fsError, fsSnapshotError } from "../utils/firestoreError";
import { getIdToken } from "firebase/auth";

import {
  collection, doc, setDoc, deleteDoc, updateDoc,
  onSnapshot, runTransaction, increment, getDoc, addDoc, serverTimestamp,
  query, where, getDocs,
} from "firebase/firestore";

/* ── CSS ── */
const CSS = `
  /* ── Modal base (igual ao Clientes) ── */
  .modal-overlay {
    position: fixed; inset: 0; z-index: 1000;
    background: rgba(0,0,0,0.78);
    backdrop-filter: blur(5px);
    display: flex; align-items: center; justify-content: center;
    padding: 20px; animation: fadeIn .15s ease;
  }
  .modal-overlay-top { z-index: 1100; }
  @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
  @keyframes slideUp {
    from { opacity: 0; transform: translateY(14px) }
    to   { opacity: 1; transform: translateY(0) }
  }

  .modal-box {
    background: var(--s1); border: 1px solid var(--border-h);
    border-radius: 16px; width: 100%; max-width: 520px;
    max-height: 92vh; overflow-y: auto;
    box-shadow: 0 28px 72px rgba(0,0,0,0.65);
    animation: slideUp .18s ease;
  }
  .modal-box-xl  { max-width: 820px; }
  .modal-box-lg  { max-width: 680px; }
  .modal-box-md  { max-width: 420px; }
  .modal-box::-webkit-scrollbar { width: 3px; }
  .modal-box::-webkit-scrollbar-thumb { background: var(--text-3); border-radius: 2px; }

  .modal-header {
    padding: 20px 22px 16px;
    border-bottom: 1px solid var(--border);
    display: flex; align-items: flex-start;
    justify-content: space-between; gap: 12px;
    position: sticky; top: 0;
    background: var(--s1); z-index: 2;
  }
  .modal-title {
    font-family: 'Sora', sans-serif;
    font-size: 16px; font-weight: 600; color: var(--text);
  }
  .modal-sub { font-size: 12px; color: var(--text-2); margin-top: 3px; }
  .modal-close {
    width: 30px; height: 30px; border-radius: 8px; flex-shrink: 0;
    background: var(--s3); border: 1px solid var(--border);
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; margin-top: 2px; transition: background .13s;
  }
  .modal-close:hover { background: var(--s2); border-color: var(--border-h); }
  .modal-body   { padding: 20px 22px; }
  .modal-footer {
    padding: 14px 22px; border-top: 1px solid var(--border);
    display: flex; justify-content: flex-end; gap: 10px;
    position: sticky; bottom: 0; background: var(--s1); z-index: 2;
  }

  /* ── Buttons ── */
  .btn-primary {
    padding: 9px 20px; border-radius: 9px;
    background: var(--gold); color: #0a0808;
    border: none; cursor: pointer;
    font-family: 'DM Sans', sans-serif;
    font-size: 13px; font-weight: 600;
    transition: opacity .13s, transform .1s;
    display: flex; align-items: center; gap: 6px;
  }
  .btn-primary:hover  { opacity: .88; }
  .btn-primary:active { transform: scale(.97); }
  .btn-primary:disabled { opacity: .5; cursor: not-allowed; }

  .btn-secondary {
    padding: 9px 20px; border-radius: 9px;
    background: var(--s3); color: var(--text-2);
    border: 1px solid var(--border); cursor: pointer;
    font-family: 'DM Sans', sans-serif; font-size: 13px;
    transition: background .13s, color .13s;
    display: flex; align-items: center; gap: 6px;
  }
  .btn-secondary:hover { background: var(--s2); color: var(--text); }

  .btn-danger {
    padding: 9px 20px; border-radius: 9px;
    background: var(--red-d); color: var(--red);
    border: 1px solid rgba(224,82,82,.25); cursor: pointer;
    font-family: 'DM Sans', sans-serif; font-size: 13px;
    transition: background .13s;
    display: flex; align-items: center; gap: 6px;
  }
  .btn-danger:hover { background: rgba(224,82,82,.18); }
  .btn-danger:disabled { opacity: .5; cursor: not-allowed; }

  .btn-warning {
    padding: 9px 20px; border-radius: 9px;
    background: rgba(245,166,35,.12); color: #F5A623;
    border: 1px solid rgba(245,166,35,.25); cursor: pointer;
    font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 600;
    transition: background .13s;
    display: flex; align-items: center; gap: 6px;
  }
  .btn-warning:hover { background: rgba(245,166,35,.2); }
  .btn-warning:disabled { opacity: .5; cursor: not-allowed; }

  .btn-icon {
    width: 30px; height: 30px; border-radius: 7px;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; border: 1px solid transparent;
    background: transparent; transition: all .13s;
  }
  .btn-icon-edit { color: var(--blue); }
  .btn-icon-edit:hover { background: var(--blue-d); border-color: rgba(91,142,240,.2); }
  .btn-icon-del  { color: var(--red); }
  .btn-icon-del:hover  { background: var(--red-d); border-color: rgba(224,82,82,.2); }
  .btn-icon-cancel { color: #F5A623; }
  .btn-icon-cancel:hover { background: rgba(245,166,35,.12); border-color: rgba(245,166,35,.25); }
  .btn-icon-view { color: var(--text-2); }
  .btn-icon-view:hover { background: var(--s3); border-color: var(--border-h); }

  .btn-green {
    padding: 9px 20px; border-radius: 9px;
    background: rgba(74,222,128,.12); color: var(--green);
    border: 1px solid rgba(74,222,128,.2); cursor: pointer;
    font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 600;
    transition: background .13s;
    display: flex; align-items: center; gap: 6px;
  }
  .btn-green:hover { background: rgba(74,222,128,.2); }

  /* ── Forms ── */
  .form-group { margin-bottom: 16px; }
  .form-label {
    display: block; font-size: 10px; font-weight: 600;
    letter-spacing: .07em; text-transform: uppercase;
    color: var(--text-2); margin-bottom: 7px;
  }
  .form-label-req { color: var(--gold); margin-left: 2px; }
  .form-input {
    width: 100%; background: var(--s2);
    border: 1px solid var(--border); border-radius: 9px;
    padding: 10px 13px; color: var(--text); font-size: 13px;
    font-family: 'DM Sans', sans-serif;
    outline: none; transition: border-color .15s, box-shadow .15s;
    box-sizing: border-box;
  }
  .form-input:focus { border-color: var(--gold); box-shadow: 0 0 0 3px rgba(200,165,94,0.1); }
  .form-input.err   { border-color: var(--red); }
  .form-error { font-size: 11px; color: var(--red); margin-top: 5px; }
  .form-row   { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .form-row-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; }

  /* ── Tabs ── */
  .vd-tabs { display:flex; gap:4px; padding:14px 22px 0; background:var(--s1); border-bottom:1px solid var(--border); flex-shrink:0; }
  .vd-tab {
    display:flex; align-items:center; gap:7px;
    padding:9px 18px; border-radius:8px 8px 0 0; cursor:pointer;
    font-family:'DM Sans',sans-serif; font-size:13px; font-weight:500;
    color:var(--text-3); background:transparent; border:1px solid transparent;
    border-bottom:none; transition:all .15s; margin-bottom:-1px;
  }
  .vd-tab:hover { color:var(--text-2); background:var(--s2); }
  .vd-tab.active { color:var(--gold); background:var(--s2); border-color:var(--border); border-bottom-color:var(--s2); }
  .vd-tab.cancelada.active { color:var(--red); }
  .vd-tab.cancelada.active .vd-tab-badge { background:rgba(224,82,82,.12); color:var(--red); }
  .vd-tab-badge {
    font-size:10px; background:var(--s3); color:var(--text-3);
    padding:1px 7px; border-radius:20px; font-weight:600;
  }
  .vd-tab.active .vd-tab-badge { background:rgba(200,165,94,0.15); color:var(--gold); }

  /* ── Row cancelada ── */
  .vd-row-cancelada {
    display: grid;
    grid-template-columns: 72px 1fr 110px 110px 1fr 100px;
    padding: 11px 18px; gap: 8px;
    border-bottom: 1px solid var(--border);
    align-items: center; font-size: 12px; color: var(--text-2);
    cursor: pointer; transition: background .1s; opacity: .85;
  }
  .vd-row-cancelada:last-child { border-bottom: none; }
  .vd-row-cancelada:hover { background: rgba(224,82,82,.04); }
  .vd-row-cancelada-head { background: var(--s2); cursor: default; opacity: 1; }
  .vd-row-cancelada-head:hover { background: var(--s2); }
  .vd-row-cancelada-head span { font-size: 10px; font-weight: 500; letter-spacing: .06em; text-transform: uppercase; color: var(--text-3); }
  .vd-cancelada-tag {
    display: inline-flex; align-items: center; gap: 4px;
    padding: 2px 8px; border-radius: 12px; font-size: 10px; font-weight: 600;
    background: rgba(224,82,82,.12); border: 1px solid rgba(224,82,82,.2); color: var(--red);
  }

  /* ── Topbar ── */
  .vd-topbar {
    padding: 14px 22px;
    background: var(--s1); border-bottom: 1px solid var(--border);
    display: flex; align-items: center; gap: 12px; flex-shrink: 0;
  }
  .vd-topbar-title { flex-shrink: 0; }
  .vd-topbar-title h1 {
    font-family: 'Sora', sans-serif; font-size: 19px; font-weight: 600;
    color: var(--text);
  }
  .vd-topbar-title p { font-size: 11px; color: var(--text-2); margin-top: 2px; }
  .vd-search {
    display: flex; align-items: center; gap: 8px;
    background: var(--s2); border: 1px solid var(--border);
    border-radius: 8px; padding: 8px 12px; width: 270px; flex: 1; min-width: 180px;
  }
  .vd-search input {
    background: transparent; border: none; outline: none;
    color: var(--text); font-size: 12px; width: 100%;
  }
  .vd-topbar-right { display: flex; align-items: center; gap: 8px; margin-left: auto; }

  /* ── Filtros de período ── */
  .vd-periods {
    display: flex; align-items: center; gap: 6px;
    padding: 12px 22px; border-bottom: 1px solid var(--border);
    background: var(--s1); flex-wrap: wrap;
  }
  .vd-period-btn {
    padding: 5px 13px; border-radius: 20px; font-size: 12px;
    font-family: 'DM Sans', sans-serif; cursor: pointer;
    border: 1px solid var(--border); background: var(--s2); color: var(--text-2);
    transition: all .13s;
  }
  .vd-period-btn:hover { border-color: var(--border-h); color: var(--text); }
  .vd-period-btn.active {
    background: var(--gold); color: #0a0808;
    border-color: var(--gold); font-weight: 600;
  }
  .vd-period-sep { width: 1px; height: 18px; background: var(--border); margin: 0 2px; }

  /* ── Período personalizado ── */
  .vd-period-custom {
    display: flex; align-items: center; gap: 8px; margin-left: 6px;
  }
  .vd-period-custom-label {
    font-size: 11px; color: var(--text-3); font-family: 'DM Sans', sans-serif;
  }
  .vd-period-date {
    background: var(--s2); border: 1px solid var(--border);
    border-radius: 7px; padding: 4px 9px;
    color: var(--text); font-size: 12px;
    font-family: 'DM Sans', sans-serif; outline: none;
    transition: border-color .13s;
    cursor: pointer;
  }
  .vd-period-date:focus { border-color: var(--gold); }
  .vd-period-date::-webkit-calendar-picker-indicator { opacity: .5; cursor: pointer; }


  /* ── Tabela ── */
  .vd-table-wrap {
    background: var(--s1); border: 1px solid var(--border);
    border-radius: 12px; overflow: hidden;
  }
  .vd-table-header {
    padding: 13px 18px;
    border-bottom: 1px solid var(--border);
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
  }
  .vd-table-title {
    font-family: 'Sora', sans-serif; font-size: 13px; font-weight: 600; color: var(--text);
    display: flex; align-items: center; gap: 8px;
  }
  .vd-count-badge {
    font-family: 'Sora', sans-serif; font-size: 11px; font-weight: 600;
    background: var(--s3); border: 1px solid var(--border-h);
    color: var(--text-2); padding: 2px 9px; border-radius: 20px;
  }
  .vd-table-actions { display: flex; gap: 6px; }

  .vd-export-btn {
    display: flex; align-items: center; gap: 5px;
    padding: 5px 11px; border-radius: 7px; font-size: 11px; font-weight: 600;
    cursor: pointer; border: 1px solid var(--border);
    background: var(--s2); color: var(--text-2);
    font-family: 'DM Sans', sans-serif; transition: all .13s;
  }
  .vd-export-btn:hover { background: var(--s3); color: var(--text); }

  .vd-row {
    display: grid;
    grid-template-columns: 72px 1fr 110px 180px 90px 80px 100px 80px;
    padding: 11px 18px; gap: 8px;
    border-bottom: 1px solid var(--border);
    align-items: center; font-size: 12px; color: var(--text-2);
    cursor: pointer; transition: background .1s;
  }
  .vd-row:last-child { border-bottom: none; }
  .vd-row:hover { background: rgba(255,255,255,0.025); }
  .vd-row-head { background: var(--s2); cursor: default; }
  .vd-row-head:hover { background: var(--s2); }
  .vd-row-head span {
    font-size: 10px; font-weight: 500; letter-spacing: .06em;
    text-transform: uppercase; color: var(--text-3);
  }

  .vd-th-sort {
    display: inline-flex; align-items: center; gap: 4px;
    cursor: pointer; user-select: none;
    transition: color .13s;
  }
  .vd-th-sort:hover { color: var(--text-2); }
  .vd-th-sort.active { color: var(--gold); }

  .vd-vid { font-family: 'Sora', sans-serif; font-size: 11px; color: var(--gold); font-weight: 500; }
  .vd-cliente { color: var(--text); font-size: 13px; font-weight: 500; }
  .vd-fp-badge {
    display: inline-flex; align-items: center;
    padding: 2px 8px; border-radius: 12px; font-size: 10px; font-weight: 600;
    background: var(--s3); border: 1px solid var(--border-h); color: var(--text-2);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 160px;
  }
  .vd-actions { display: flex; align-items: center; gap: 5px; justify-content: flex-end; }
  .vd-total { font-family: 'Sora', sans-serif; font-size: 12px; font-weight: 600; color: var(--green); }
  .vd-empty, .vd-loading { padding: 56px 20px; text-align: center; color: var(--text-3); font-size: 13px; }

  /* ── Modal Nova Venda ── */
  .nv-tabs {
    display: flex; gap: 6px; margin-bottom: 18px;
  }
  .nv-tab {
    display: flex; align-items: center; gap: 6px;
    padding: 7px 16px; border-radius: 9px; font-size: 12px; font-weight: 600;
    cursor: pointer; border: 1px solid var(--border);
    background: var(--s2); color: var(--text-2);
    font-family: 'DM Sans', sans-serif; transition: all .13s;
  }
  .nv-tab.active {
    background: var(--gold); color: #0a0808; border-color: var(--gold);
  }
  .nv-tab:not(.active):hover { background: var(--s3); color: var(--text); }

  /* autocomplete */
  .nv-autocomplete { position: relative; }
  .nv-ac-list {
    position: absolute; top: 100%; left: 0; right: 0; z-index: 9999;
    background: var(--s1); border: 1px solid var(--border-h);
    border-radius: 9px; max-height: 200px; overflow-y: auto;
    box-shadow: 0 12px 40px rgba(0,0,0,0.5); margin-top: 3px;
  }
  .nv-ac-item {
    padding: 9px 13px; cursor: pointer; font-size: 13px; color: var(--text);
    transition: background .1s; display: flex; align-items: center; justify-content: space-between;
  }
  .nv-ac-item:hover { background: var(--s2); }
  .nv-ac-item-sub { font-size: 11px; color: var(--text-3); }
  .nv-ac-empty { padding: 10px 13px; font-size: 12px; color: var(--text-3); text-align: center; }

  /* itens da venda */
  .nv-items-header {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 10px;
  }
  .nv-items-label {
    font-size: 10px; font-weight: 600; letter-spacing: .07em;
    text-transform: uppercase; color: var(--text-2);
  }
  .nv-add-item-btn {
    display: flex; align-items: center; gap: 5px;
    padding: 5px 12px; border-radius: 8px; font-size: 12px; font-weight: 600;
    cursor: pointer; border: 1px solid rgba(200,165,94,.3);
    background: rgba(200,165,94,.08); color: var(--gold);
    font-family: 'DM Sans', sans-serif; transition: all .13s;
  }
  .nv-add-item-btn:hover { background: rgba(200,165,94,.14); }

  .nv-item-row {
    display: grid; grid-template-columns: 1fr 70px 110px 110px 90px 32px;
    gap: 8px; align-items: start; margin-bottom: 8px;
    padding: 10px; background: var(--s2); border: 1px solid var(--border);
    border-radius: 10px;
  }
  .nv-item-field-label {
    font-size: 9px; font-weight: 600; letter-spacing: .06em;
    text-transform: uppercase; color: var(--text-3); margin-bottom: 5px;
  }
  .nv-item-remove {
    width: 28px; height: 28px; border-radius: 7px;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; border: 1px solid transparent;
    background: transparent; color: var(--red); margin-top: 14px;
    transition: all .13s;
  }
  .nv-item-remove:hover { background: var(--red-d); border-color: rgba(224,82,82,.2); }

  .nv-totals-bar {
    display: flex; gap: 16px; padding: 12px 14px;
    background: var(--s2); border: 1px solid var(--border);
    border-radius: 10px; margin-top: 14px; flex-wrap: wrap;
  }
  .nv-total-cell { display: flex; flex-direction: column; gap: 2px; }
  .nv-total-label { font-size: 9px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--text-3); }
  .nv-total-val { font-family: 'Sora', sans-serif; font-size: 13px; font-weight: 600; }

  .nv-section-sep {
    height: 1px; background: var(--border); margin: 18px 0;
  }

  /* ── Modal Detalhe Venda ── */
  .dv-meta {
    display: grid; grid-template-columns: 1fr 1fr 1fr;
    gap: 12px; margin-bottom: 18px;
  }
  .dv-meta-card {
    background: var(--s2); border: 1px solid var(--border);
    border-radius: 10px; padding: 10px 13px;
  }
  .dv-meta-label { font-size: 9px; font-weight: 600; letter-spacing: .07em; text-transform: uppercase; color: var(--text-3); margin-bottom: 4px; }
  .dv-meta-val { font-size: 13px; color: var(--text); font-weight: 500; }
  .dv-meta-obs {
    background: var(--s2); border: 1px solid var(--border);
    border-radius: 10px; padding: 10px 13px; margin-bottom: 18px;
  }
  .dv-table {
    background: var(--s2); border: 1px solid var(--border);
    border-radius: 10px; overflow: hidden; margin-bottom: 14px;
  }
  .dv-thead {
    display: grid; grid-template-columns: 1fr 60px 110px 110px 100px 110px;
    padding: 8px 12px; background: var(--s3);
    border-bottom: 1px solid var(--border); gap: 8px;
  }
  .dv-thead span {
    font-size: 9px; font-weight: 600; letter-spacing: .06em;
    text-transform: uppercase; color: var(--text-3);
  }
  .dv-trow {
    display: grid; grid-template-columns: 1fr 60px 110px 110px 100px 110px;
    padding: 10px 12px; border-bottom: 1px solid var(--border);
    gap: 8px; font-size: 12px; color: var(--text-2);
    align-items: center;
  }
  .dv-trow:last-child { border-bottom: none; }
  .dv-nome { color: var(--text); font-weight: 500; display: flex; align-items: center; gap: 6px; }
  .dv-totals {
    display: flex; gap: 12px; padding: 12px 14px;
    background: var(--s2); border: 1px solid var(--border);
    border-radius: 10px; flex-wrap: wrap;
  }
  .dv-total-cell { display: flex; flex-direction: column; gap: 2px; }
  .dv-total-label { font-size: 9px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--text-3); }
  .dv-total-val { font-family: 'Sora', sans-serif; font-size: 13px; font-weight: 600; }

  .dv-imprimir {
    display: flex; align-items: center; gap: 6px;
    padding: 7px 14px; border-radius: 8px; font-size: 12px; font-weight: 600;
    cursor: pointer; border: 1px solid var(--border);
    background: var(--s3); color: var(--text-2);
    font-family: 'DM Sans', sans-serif; transition: all .13s;
    margin-bottom: 16px;
  }
  .dv-imprimir:hover { background: var(--s2); color: var(--text); }

  /* ── Confirm ── */
  .confirm-body {
    padding: 24px 22px; text-align: center;
    font-size: 13px; color: var(--text-2); line-height: 1.6;
  }
  .confirm-icon { font-size: 28px; margin-bottom: 12px; }

  /* ── Recibo Print ── */
  /*
   * ATENÇÃO: não usar "body > *:not(#recibo-print-root) { display:none }"
   * porque em React o #recibo-print-root fica dentro do #root (filho do body),
   * o que faz o #root inteiro sumir levando o recibo junto.
   * A abordagem correta é visibility: hidden no body e visible no root do recibo,
   * pois visibility pode ser sobreposta por filhos, diferente de display.
   */
  @media print {
    body { visibility: hidden !important; }
    #recibo-print-root {
      visibility: visible !important;
      display: block !important;
      position: fixed; top: 0; left: 0; width: 100%; z-index: 99999;
    }
    #recibo-print-root * { visibility: visible !important; }
    .recibo-print {
      font-family: 'Courier New', monospace;
      width: 80mm; margin: 0 auto; padding: 8mm;
      font-size: 12px; color: #000 !important; background: #fff;
    }
    .recibo-print * { color: #000 !important; }
  }
  #recibo-print-root { display: none; }

  /* ── Modal Estoque Insuficiente ── */
  .estoque-ins-list {
    margin: 14px 0 0; display: flex; flex-direction: column; gap: 8px;
  }
  .estoque-ins-item {
    display: flex; align-items: center; justify-content: space-between;
    background: var(--s2); border: 1px solid rgba(224,82,82,.2);
    border-radius: 10px; padding: 10px 14px; gap: 12px;
  }
  .estoque-ins-nome { font-size: 13px; color: var(--text); font-weight: 500; flex: 1; }
  .estoque-ins-qtds { display: flex; gap: 10px; flex-shrink: 0; }
  .estoque-ins-badge {
    font-size: 11px; font-weight: 600; padding: 2px 9px; border-radius: 12px;
    font-family: 'DM Sans', sans-serif;
  }
  .estoque-ins-badge.solicitado { background: rgba(200,165,94,.12); color: var(--gold); border: 1px solid rgba(200,165,94,.25); }
  .estoque-ins-badge.disponivel { background: var(--red-d); color: var(--red); border: 1px solid rgba(224,82,82,.25); }

  /* ── Sinal (pagamento parcial) ── */
  .nv-sinal-box {
    background: rgba(91,142,240,.07); border: 1px solid rgba(91,142,240,.2);
    border-radius: 10px; padding: 12px 14px; margin-top: 10px;
  }
  .nv-sinal-row {
    display: flex; justify-content: space-between; align-items: center;
    font-size: 12px; color: var(--text-2); margin-bottom: 4px;
  }
  .nv-sinal-row:last-child { margin-bottom: 0; }
  .nv-sinal-restante {
    font-family: 'Sora', sans-serif; font-size: 14px; font-weight: 700; color: var(--blue);
  }

  /* ── Parcelas cartão ── */
  .nv-parcelas-wrap {
    display: flex; gap: 6px; flex-wrap: wrap; margin-top: 8px;
  }
  .nv-parcela-btn {
    padding: 5px 11px; border-radius: 7px; font-size: 11px; font-weight: 600;
    cursor: pointer; border: 1px solid var(--border);
    background: var(--s2); color: var(--text-2);
    font-family: 'DM Sans', sans-serif; transition: all .13s;
    white-space: nowrap;
  }
  .nv-parcela-btn:hover { background: var(--s3); color: var(--text); }
  .nv-parcela-btn.active {
    background: rgba(200,165,94,0.15); border-color: var(--gold); color: var(--gold);
  }
  .nv-taxa-info {
    font-size: 11px; color: var(--text-3); margin-top: 6px;
  }
  .nv-taxa-info strong { color: var(--text-2); }

  /* ── Botão Gerar QrCode Pix ── */
  .btn-pix-qr {
    padding: 9px 20px; border-radius: 9px;
    background: rgba(200,165,94,0.12); color: var(--gold);
    border: 1px solid rgba(200,165,94,0.35); cursor: pointer;
    font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 600;
    transition: background .13s, transform .1s;
    display: flex; align-items: center; gap: 7px;
  }
  .btn-pix-qr:hover { background: rgba(200,165,94,0.2); }
  .btn-pix-qr:active { transform: scale(.97); }
  .btn-pix-qr:disabled { opacity: .5; cursor: not-allowed; }

  @keyframes vd-pulsar {
    0%   { box-shadow: 0 0 0 0 rgba(200,165,94,0.5); }
    70%  { box-shadow: 0 0 0 8px rgba(200,165,94,0); }
    100% { box-shadow: 0 0 0 0 rgba(200,165,94,0); }
  }
  @keyframes vd-popIn {
    0%   { transform: scale(0.5); opacity: 0; }
    70%  { transform: scale(1.1); }
    100% { transform: scale(1); opacity: 1; }
  }
  @keyframes vd-spin {
    to { transform: rotate(360deg); }
  }
`;

/* ── Helpers ── */
const fmtR$ = (v) =>
  `R$ ${Number(v || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;

const fmtData = (d) => {
  if (!d) return "—";
  try {
    const dt = d?.toDate ? d.toDate() : new Date(d);
    return dt.toLocaleDateString("pt-BR");
  } catch { return String(d); }
};

const gerarIdVenda = (cnt) => `V${String(cnt + 1).padStart(4, "0")}`;

const PERIODS = ["Tudo", "Hoje", "7 dias", "30 dias", "Este mês", "Personalizado"];

function filtrarPorPeriodo(vendas, period, dataInicio = "", dataFim = "") {
  if (period === "Tudo") return vendas;
  if (period === "Personalizado") {
    const ini = dataInicio ? new Date(dataInicio + "T00:00:00") : null;
    const fim = dataFim    ? new Date(dataFim    + "T23:59:59") : null;
    return vendas.filter(v => {
      try {
        const dt = v.data?.toDate ? v.data.toDate() : new Date(v.data);
        if (ini && dt < ini) return false;
        if (fim && dt > fim) return false;
        return true;
      } catch { return false; }
    });
  }
  const now = new Date();
  const start = new Date();
  if (period === "Hoje")      { start.setHours(0, 0, 0, 0); }
  else if (period === "7 dias")   { start.setDate(now.getDate() - 7); }
  else if (period === "30 dias")  { start.setDate(now.getDate() - 30); }
  else if (period === "Este mês") { start.setDate(1); start.setHours(0, 0, 0, 0); }
  return vendas.filter(v => {
    try {
      const dt = v.data?.toDate ? v.data.toDate() : new Date(v.data);
      return dt >= start;
    } catch { return false; }
  });
}

const FORMAS_PAGAMENTO = [
  "Pix", "Dinheiro", "Cartão de Crédito", "Cartão de Débito",
  "Boleto", "Transferência", "Sinal", "Parcelado", "Outro",
];

/* Taxas padrão — usadas como fallback enquanto o Firestore carrega */
const TAXAS_DEFAULT = {
  debito:     1.99,
  pix:        0,
  credito_1:  2.99, credito_2:  3.19, credito_3:  3.39,
  credito_4:  3.59, credito_5:  3.79, credito_6:  3.99,
  credito_7:  4.19, credito_8:  4.39, credito_9:  4.59,
  credito_10: 4.79, credito_11: 4.99, credito_12: 5.19,
};

/* ── Recibo de impressão ── */
function imprimirRecibo(venda, empresa) {
  const el = document.getElementById("recibo-print-root");
  if (!el) return;
  const itens = venda.itens || [];
  const descontos = itens.reduce((s, i) => s + (i.desconto || 0), 0);

  /* Informações de parcelamento e taxa */
  const temTaxa = venda.valorTaxa > 0;
  const temParc = venda.parcelas > 1;

  /* Forma de pagamento — suporta múltiplos (pagamentos[]) ou campo simples */
  const isSinal = venda.formaPagamento === "Sinal" && venda.valorPago != null;
  const pagamentos = venda.pagamentos && venda.pagamentos.length > 0
    ? venda.pagamentos
    : [{ label: venda.formaPagamento || "—", valor: isSinal ? venda.valorPago : venda.total }];

  const pgtoLinhas = pagamentos.map(p => {
    const label = temParc && pagamentos.length === 1
      ? `${p.label} — ${venda.parcelas}x de ${fmtR$(venda.total / venda.parcelas)}`
      : p.label;
    return `
      <div style="display:flex;justify-content:space-between;font-size:12px;">
        <span>${label}</span>
        <span style="font-weight:bold;">${fmtR$(p.valor ?? venda.total)}</span>
      </div>`;
  }).join("");

  /* Cabeçalho da empresa */
  const logoHtml = empresa?.logo
    ? `<div style="text-align:center;margin-bottom:6px;">
         <img src="${escapeHtml(empresa.logo)}" alt="Logo" style="max-height:60px;max-width:180px;filter:grayscale(100%);object-fit:contain;" />
       </div>`
    : "";
  const nomeEmpresa = empresa?.nomeEmpresa
    ? `<div style="text-align:center;font-weight:bold;font-size:14px;margin-bottom:3px;">${escapeHtml(empresa.nomeEmpresa)}</div>`
    : `<div style="text-align:center;font-weight:bold;font-size:14px;margin-bottom:3px;">ASSENT</div>`;
  const cnpjHtml = empresa?.cnpj
    ? `<div style="text-align:center;font-size:10px;margin-bottom:2px;">CNPJ: ${escapeHtml(empresa.cnpj)}</div>`
    : "";
  const enderecoHtml = empresa?.endereco
    ? `<div style="text-align:center;font-size:10px;margin-bottom:2px;">${escapeHtml(empresa.endereco)}</div>`
    : "";

  el.innerHTML = `
    <div class="recibo-print">
      ${logoHtml}
      ${nomeEmpresa}
      ${cnpjHtml}
      ${enderecoHtml}
      <div style="text-align:center;font-size:11px;margin:6px 0 10px;">Recibo de Venda</div>
      <div style="border-top:1px dashed #000;margin:6px 0;"></div>

      <div style="font-size:12px;"><strong>ID:</strong> ${escapeHtml(venda.idVenda || venda.id)}</div>
      <div style="font-size:12px;"><strong>Data:</strong> ${fmtData(venda.data)}</div>
      <div style="font-size:12px;"><strong>Cliente:</strong> ${escapeHtml(venda.cliente || "—")}</div>
      ${venda.vendedor ? `<div style="font-size:12px;"><strong>Vendedor:</strong> ${escapeHtml(venda.vendedor)}</div>` : ""}

      <div style="border-top:1px dashed #000;margin:8px 0;"></div>

      <div style="display:grid;grid-template-columns:1fr auto auto;gap:2px 8px;font-size:11px;font-weight:bold;margin-bottom:4px;">
        <span>PRODUTO / SERVIÇO</span>
        <span style="text-align:right;">QTD</span>
        <span style="text-align:right;">TOTAL</span>
      </div>
      ${itens.map(i => {
        const totalItem = (i.preco || 0) * (i.qtd || 1) - (i.desconto || 0);
        return `
          <div style="display:grid;grid-template-columns:1fr auto auto;gap:1px 8px;font-size:11px;margin-bottom:5px;">
            <span style="font-weight:bold;">${escapeHtml(i.nome || i.produto || "Item livre")}</span>
            <span style="text-align:right;font-weight:bold;">${i.qtd}x</span>
            <span style="text-align:right;font-weight:bold;">${fmtR$(totalItem)}</span>
            <span style="font-size:10px;color:#444;grid-column:1/-1;">Unitário: ${fmtR$(i.preco)}</span>
            ${i.desconto > 0 ? `<span style="font-size:10px;color:#444;grid-column:1/-1;">Desconto: -${fmtR$(i.desconto)}</span>` : ""}
          </div>`;
      }).join("")}

      <div style="border-top:1px dashed #000;margin:8px 0;"></div>

      ${descontos > 0 ? `
        <div style="display:flex;justify-content:space-between;font-size:11px;">
          <span>Descontos</span><span>-${fmtR$(descontos)}</span>
        </div>` : ""}
      ${temTaxa ? `
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#444;">
          <span>Taxa ${venda.formaPagamento === "Pix" ? "PIX" : "Cartão"} (${venda.taxaPercentual}%)</span><span>${fmtR$(venda.valorTaxa)}</span>
        </div>` : ""}
      <div style="display:flex;justify-content:space-between;font-weight:bold;font-size:14px;margin-top:4px;">
        <span>TOTAL</span><span>${fmtR$(venda.total)}</span>
      </div>

      ${venda.formaPagamento === "Sinal" && venda.valorPago != null ? `
        <div style="border-top:1px dashed #000;margin:8px 0;"></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;">
          <span>Sinal recebido</span><span>${fmtR$(venda.valorPago)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:bold;">
          <span>Restante a pagar</span><span>${fmtR$(venda.valorRestante)}</span>
        </div>
        ${venda.dataVencSinal ? `<div style="font-size:11px;color:#555;">Vencimento: ${venda.dataVencSinal.split("-").reverse().join("/")}</div>` : ""}
      ` : ""}

      <div style="border-top:1px dashed #000;margin:8px 0;"></div>

      <div style="font-size:12px;font-weight:bold;margin-bottom:4px;">FORMA DE PAGAMENTO</div>
      ${pgtoLinhas}

      ${venda.observacao ? `
        <div style="border-top:1px dashed #000;margin:8px 0;"></div>
        <div style="font-size:11px;"><strong>Obs:</strong> ${escapeHtml(venda.observacao)}</div>` : ""}

      <div style="text-align:center;font-size:10px;margin-top:14px;">Obrigado!</div>
    </div>
  `;
  window.print();
}

/* ── Sanitizar HTML para prevenir XSS ── */
function escapeHtml(text) {
  if (!text) return "";
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  };
  return String(text).replace(/[&<>"']/g, (char) => map[char]);
}

/* ── Escapar CSV para prevenir injection ── */
function escaparCSV(valor) {
  if (!valor) return "";
  const str = String(valor);
  // Prevenir fórmulas: =, +, -, @
  if (/^[=+\-@]/.test(str)) {
    return `"'${str}"`;
  }
  // Escapar aspas duplas e envolver em aspas
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function exportarCSV(vendas) {
  const header = "ID,Cliente,Data,Pagamento,Vendedor,Itens,Total\n";
  const rows = vendas.map(v =>
    `${escaparCSV(v.idVenda || v.id)},${escaparCSV(v.cliente || "")},${escaparCSV(fmtData(v.data))},${escaparCSV(v.formaPagamento || "")},${escaparCSV(v.vendedor || "")},${v.itens?.length || 0},${escaparCSV(String(Number(v.total) || 0))}`
  ).join("\n");
  const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "vendas.csv"; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 100);
}


/* ══════════════════════════════════════════════════
   MODAL QR CODE PIX — mesma lógica do PDV
   via Cloud Functions + onSnapshot Firestore
   ══════════════════════════════════════════════════ */
function ModalQrPixVendas({ valor, descricao, tenantUid, onPago, onClose }) {
  const [fase,     setFase]     = useState("gerando");
  const [qrBase64, setQrBase64] = useState("");
  const [qrCode,   setQrCode]   = useState("");
  const [errMsg,   setErrMsg]   = useState("");
  const [copiado,  setCopiado]  = useState(false);
  const [segundos, setSegundos] = useState(0);

  const unsubRef      = useRef(null);
  const pollingRef    = useRef(null);
  const countRef      = useRef(null);
  const mountedRef    = useRef(true);
  const confirmadoRef = useRef(false);

  const fmtV = (v) =>
    Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  useEffect(() => {
    mountedRef.current    = true;
    confirmadoRef.current = false;
    gerarQr();
    return () => {
      mountedRef.current = false;
      unsubRef.current?.();
      clearInterval(pollingRef.current);
      clearInterval(countRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const confirmarPagamento = useCallback(() => {
    if (confirmadoRef.current) return;
    confirmadoRef.current = true;
    unsubRef.current?.();
    clearInterval(pollingRef.current);
    clearInterval(countRef.current);
    if (mountedRef.current) {
      setFase("confirmado");
      setTimeout(() => onPago && onPago(valor), 1200);
    }
  }, [onPago, valor]);

  const CF_BASE = "https://us-central1-assent-2b945.cloudfunctions.net";

  const callCF = async (nome, body) => {
    const token = await getIdToken(auth.currentUser);
    const res   = await fetch(`${CF_BASE}/${nome}`, {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `Erro ${res.status}`);
    return data;
  };

  const gerarQr = async () => {
    setFase("gerando");
    setErrMsg("");
    try {
      const result = await callCF("gerarPixQr", { tenantUid, valor, descricao });
      const { paymentId, qrCodeBase64, qrCode: qrText } = result;

      if (!mountedRef.current) return;
      setQrBase64(qrCodeBase64);
      setQrCode(qrText);
      setFase("aguardando");
      setSegundos(0);

      const payRef = doc(db, "users", tenantUid, "pagamentosQr", String(paymentId));
      unsubRef.current = onSnapshot(payRef, (snap) => {
        if (!snap.exists()) return;
        const status = snap.data()?.status;
        if (status === "approved") confirmarPagamento();
        if (status === "rejected" || status === "cancelled") {
          unsubRef.current?.();
          clearInterval(pollingRef.current);
          clearInterval(countRef.current);
          if (mountedRef.current) {
            setErrMsg("Pagamento recusado ou cancelado pelo Mercado Pago.");
            setFase("erro");
          }
        }
      }, fsSnapshotError("Vendas:pagamentoQr"));

      pollingRef.current = setInterval(async () => {
        if (!mountedRef.current || confirmadoRef.current) return;
        try {
          const res = await callCF("consultarPagamento", { tenantUid, paymentId });
          if (res?.status === "approved") confirmarPagamento();
        } catch { /* polling silencioso */ }
      }, 8000);

      countRef.current = setInterval(() => {
        if (mountedRef.current) setSegundos(s => s + 1);
      }, 1000);

    } catch (e) {
      if (!mountedRef.current) return;
      setErrMsg(e?.message || "Erro ao gerar QR Code. Verifique as configurações.");
      setFase("erro");
    }
  };

  const copiarCodigo = () => {
    if (!qrCode) return;
    navigator.clipboard.writeText(qrCode).then(() => {
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    });
  };

  const formatarTempo = (s) => {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}m ${r}s` : `${r}s`;
  };

  const handleCancelar = () => {
    unsubRef.current?.();
    clearInterval(pollingRef.current);
    clearInterval(countRef.current);
    onClose();
  };

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 10000,
        background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "'DM Sans','Segoe UI',sans-serif",
        animation: "fadeIn .15s ease",
      }}
      onClick={fase === "aguardando" ? undefined : onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: "#13151d",
          border: "1px solid rgba(255,255,255,0.1)",
          borderRadius: 20,
          width: 380,
          maxWidth: "calc(100vw - 32px)",
          boxShadow: "0 32px 80px rgba(0,0,0,0.8), 0 0 0 1px rgba(200,165,94,0.12)",
          overflow: "hidden",
          animation: "slideUp .2s ease",
        }}
      >
        {/* Header */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "16px 20px",
          borderBottom: "1px solid rgba(255,255,255,0.07)",
          background: "rgba(255,255,255,0.02)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{
              width: 34, height: 34, borderRadius: 10,
              background: "rgba(200,165,94,0.12)", border: "1px solid rgba(200,165,94,0.3)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <QrCode size={16} color="#c8a55e" />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#e8e8f0" }}>Pagar com PIX</div>
              <div style={{ fontSize: 11, color: "#5c5e72" }}>Mercado Pago · pagamento instantâneo</div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: "#5c5e72", display: "flex" }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Valor */}
        <div style={{
          textAlign: "center", padding: "16px 20px 8px",
          background: "linear-gradient(180deg, rgba(200,165,94,0.06), transparent)",
        }}>
          <div style={{ fontSize: 11, color: "#5c5e72", marginBottom: 4, textTransform: "uppercase", letterSpacing: ".07em" }}>
            Valor a receber
          </div>
          <div style={{ fontSize: 32, fontWeight: 800, color: "#c8a55e", letterSpacing: "-.01em" }}>
            {fmtV(valor)}
          </div>
        </div>

        {/* Corpo */}
        <div style={{ padding: "12px 20px 20px" }}>

          {/* GERANDO */}
          {fase === "gerando" && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "24px 0" }}>
              <div style={{
                width: 56, height: 56, borderRadius: "50%",
                border: "3px solid rgba(200,165,94,0.2)",
                borderTopColor: "#c8a55e",
                animation: "vd-spin .8s linear infinite",
              }} />
              <div style={{ fontSize: 13, color: "#7a7c96", textAlign: "center" }}>
                Gerando QR Code via Mercado Pago...
              </div>
            </div>
          )}

          {/* AGUARDANDO */}
          {fase === "aguardando" && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
              <div style={{
                background: "#fff", borderRadius: 14, padding: 12,
                boxShadow: "0 4px 24px rgba(0,0,0,0.4)",
                border: "3px solid rgba(200,165,94,0.4)",
              }}>
                <img
                  src={`data:image/png;base64,${qrBase64}`}
                  alt="QR Code PIX"
                  style={{ width: 200, height: 200, display: "block" }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{
                  width: 8, height: 8, borderRadius: "50%",
                  background: "#c8a55e",
                  animation: "vd-pulsar 2s infinite",
                }} />
                <span style={{ fontSize: 12, color: "#7a7c96" }}>
                  Aguardando pagamento · {formatarTempo(segundos)}
                </span>
              </div>

              <div style={{ fontSize: 12, color: "#5c5e72", textAlign: "center", lineHeight: 1.6 }}>
                Escaneie o QR Code com o app do banco ou Mercado Pago.<br/>
                A venda será finalizada automaticamente.
              </div>

              <div style={{
                width: "100%", background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, overflow: "hidden",
              }}>
                <div style={{ fontSize: 10, color: "#5c5e72", padding: "8px 12px 4px", textTransform: "uppercase", letterSpacing: ".06em" }}>
                  Pix Copia e Cola
                </div>
                <div style={{ padding: "0 12px 4px", fontSize: 10, color: "#7a7c96", wordBreak: "break-all", lineHeight: 1.5 }}>
                  {qrCode.slice(0, 60)}...
                </div>
                <button
                  onClick={copiarCodigo}
                  style={{
                    width: "100%", padding: "9px 12px",
                    background: copiado ? "rgba(72,187,120,0.12)" : "rgba(255,255,255,0.04)",
                    border: "none", borderTop: "1px solid rgba(255,255,255,0.07)",
                    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                    color: copiado ? "#48bb78" : "#9193a5",
                    fontSize: 12, fontWeight: 600,
                    fontFamily: "'DM Sans',sans-serif",
                    transition: "all .15s",
                  }}
                >
                  <Copy size={12} />
                  {copiado ? "Código copiado!" : "Copiar código"}
                </button>
              </div>

              <button
                onClick={handleCancelar}
                style={{
                  background: "none", border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: 8, padding: "7px 16px",
                  color: "#5c5e72", fontSize: 12, cursor: "pointer",
                  fontFamily: "'DM Sans',sans-serif", transition: "all .13s",
                }}
              >
                Cancelar pagamento
              </button>
            </div>
          )}

          {/* CONFIRMADO */}
          {fase === "confirmado" && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "20px 0" }}>
              <div style={{
                width: 64, height: 64, borderRadius: "50%",
                background: "rgba(72,187,120,0.12)", border: "2px solid rgba(72,187,120,0.4)",
                display: "flex", alignItems: "center", justifyContent: "center",
                animation: "vd-popIn .3s ease",
              }}>
                <CheckCircle size={32} color="#48bb78" />
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "#48bb78" }}>Pagamento Confirmado!</div>
              <div style={{ fontSize: 12, color: "#5c5e72", textAlign: "center" }}>
                {fmtV(valor)} recebido via PIX<br/>Finalizando venda automaticamente...
              </div>
            </div>
          )}

          {/* ERRO */}
          {fase === "erro" && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "16px 0" }}>
              <div style={{
                width: 52, height: 52, borderRadius: "50%",
                background: "rgba(224,82,82,0.12)", border: "2px solid rgba(224,82,82,0.3)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <AlertCircle size={24} color="#e05252" />
              </div>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#e05252" }}>Erro ao gerar QR Code</div>
              <div style={{
                background: "rgba(224,82,82,0.07)", border: "1px solid rgba(224,82,82,0.2)",
                borderRadius: 9, padding: "10px 14px",
                fontSize: 12, color: "#c07070", lineHeight: 1.6, textAlign: "center", width: "100%",
              }}>
                {errMsg}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={gerarQr}
                  style={{
                    padding: "9px 18px", borderRadius: 9,
                    background: "linear-gradient(135deg,#d4b06a,#c8a55e)",
                    color: "#0a0a0a", border: "none", cursor: "pointer",
                    fontSize: 13, fontWeight: 700, fontFamily: "'DM Sans',sans-serif",
                  }}
                >
                  Tentar novamente
                </button>
                <button
                  onClick={onClose}
                  style={{
                    padding: "9px 18px", borderRadius: 9,
                    background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)",
                    color: "#9193a5", cursor: "pointer",
                    fontSize: 13, fontFamily: "'DM Sans',sans-serif",
                  }}
                >
                  Fechar
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════
   MODAL: Nova / Editar Venda  ← VERSÃO CORRIGIDA
   ══════════════════════════════════════════════════ */
function ModalNovaVenda({ venda, uid, cargo, vendedorId: vendedorIdLogado, vendedorNome: vendedorNomeLogado, clientes, produtos, servicos, vendedores, taxas, empresa, onSave, onClose }) {
  const isEdit = !!venda;

  const [tipo, setTipo] = useState(venda?.tipo || "produto");

  // Cabeçalho
  const [clienteSearch, setClienteSearch] = useState(venda?.cliente || "");
  const [clienteIdSel, setClienteIdSel]   = useState(venda?.clienteId || null);
  const [clienteAC, setClienteAC] = useState(false);
  const [dataVenda, setDataVenda] = useState(() => {
    const toLocalDate = (d) => {
      const dt = d?.toDate ? d.toDate() : new Date(d);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const day = String(dt.getDate()).padStart(2, "0");
      return `${y}-${m}-${day}`;
    };
    if (venda?.data) return toLocalDate(venda.data);
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,"0")}-${String(n.getDate()).padStart(2,"0")}`;
  });
  // Vendedor: se cargo=vendedor, sempre usa o próprio nome (não pode trocar)
  const isVendedorCargo = cargo === "vendedor";
  const podeEscolherVendedor = cargo === "admin" || cargo === "comercial";

  // Se cargo === "vendedor", sempre trava no próprio nome — em criação E edição.
  // Admin/comercial podem escolher; em nova venda, pré-preenche com o próprio nome.
  const [vendedor, setVendedor] = useState(
    isVendedorCargo
      ? (vendedorNomeLogado || "")
      : (venda?.vendedor || vendedorNomeLogado || "")
  );
  // vendedorId: ID do cadastro (V0001 etc) — usado para relatórios e comissões
  const [vendedorIdSel, setVendedorIdSel] = useState(
    isVendedorCargo
      ? (vendedorIdLogado || "")
      : (venda?.vendedorId || (!venda ? (vendedorIdLogado || "") : ""))
  );
  const [vendedorCargo, setVendedorCargo] = useState(
    isVendedorCargo ? cargo : (venda?.vendedorCargo || (!venda ? cargo : ""))
  );
  const [formaPgto, setFormaPgto] = useState(venda?.formaPagamento || "");
  const [observacao, setObservacao] = useState(venda?.observacao || "");

  /* Parcelas — só relevante quando formaPgto === "Cartão de Crédito" */
  const [parcelas, setParcelas] = useState(venda?.parcelas || 1);

  /* Sinal — só relevante quando formaPgto === "Sinal" */
  const [valorSinal, setValorSinal]       = useState(venda?.valorPago != null ? String(venda.valorPago) : "");
  const [dataVencSinal, setDataVencSinal] = useState(venda?.dataVencSinal || "");

  // Itens da venda
  const [itens, setItens] = useState(
    venda?.itens?.length ? venda.itens : [itemVazio(venda?.tipo || "produto")]
  );

  // ←←← ESTADOS NECESSÁRIOS PARA AUTOCOMPLETE
  const [itemSearches, setItemSearches] = useState(
    venda?.itens?.length 
      ? venda.itens.map(i => i.nome || "") 
      : [""]
  );
  const [itemAC, setItemAC] = useState(null); // índice do item com autocomplete aberto

  const [salvando, setSalvando] = useState(false);
  const [erros, setErros] = useState({});
  const [estoqueInsuficienteInfo, setEstoqueInsuficienteInfo] = useState(null); // [{nome, qtdPedida, estoqueAtual}]

  /* ── QR Pix ── */
  const [showQrPix, setShowQrPix] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  function itemVazio(tipoAtual = "produto") {
    return {
      produtoId: "",
      nome: "",
      qtd: 1,
      preco: 0,
      custo: 0,
      desconto: 0,
      tipo: tipoAtual,
    };
  }

  /* Atualiza o tipo de todos os itens quando o tipo da venda muda */
  useEffect(() => {
    setItens(prevItens =>
      prevItens.map(item => ({
        ...item,
        tipo,
      }))
    );
  }, [tipo]);

  /* Autocomplete de produtos/serviços */
  const catalogoFiltrado = (search) => {
    const lista = tipo === "servico" ? servicos : produtos;
    if (!search.trim()) return lista.slice(0, 8);
    const q = search.toLowerCase();
    return lista.filter(p =>
      p.nome?.toLowerCase().includes(q) || p.id?.toLowerCase().includes(q)
    ).slice(0, 8);
  };

  const selecionarProduto = (idx, prod) => {
    const novo = [...itens];
    novo[idx] = {
      ...novo[idx],
      produtoId: prod.id,
      nome: prod.nome,
      preco: prod.preco || 0,
      custo: prod.custo || prod.precoCusto || 0,
      tipo: tipo,
    };
    setItens(novo);

    const ns = [...itemSearches];
    ns[idx] = prod.nome;
    setItemSearches(ns);
    setItemAC(null);
  };

  const atualizarItem = (idx, campo, valor) => {
    const novo = [...itens];
    novo[idx] = { ...novo[idx], [campo]: valor };
    setItens(novo);
  };

  const adicionarItem = () => {
    setItens([...itens, itemVazio(tipo)]);
    setItemSearches([...itemSearches, ""]);
  };

  const removerItem = (idx) => {
    if (itens.length === 1) return;
    setItens(itens.filter((_, i) => i !== idx));
    setItemSearches(itemSearches.filter((_, i) => i !== idx));
  };

  /* Cálculos */
  const calculos = useMemo(() => {
    const subtotal  = itens.reduce((s, i) => s + (parseFloat(i.preco) || 0) * (parseInt(i.qtd) || 1), 0);
    const descontos = itens.reduce((s, i) => s + (parseFloat(i.desconto) || 0), 0);
    const custo     = itens.reduce((s, i) => s + (parseFloat(i.custo) || 0) * (parseInt(i.qtd) || 1), 0);
    const total     = subtotal - descontos;
    return { subtotal, descontos, custo, total, lucro: total - custo };
  }, [itens]);

  /* ── Taxa de cartão/pix — calculado de forma isolada, não altera lógica de calculos ── */
  const taxaInfo = useMemo(() => {
    const isCredito = formaPgto === "Cartão de Crédito";
    const isDebito  = formaPgto === "Cartão de Débito";
    const isPix     = formaPgto === "Pix";

    /* PIX: só aplica se a taxa configurada for > 0 */
    if (isPix) {
      const taxaPercentual = parseFloat(taxas?.pix ?? TAXAS_DEFAULT.pix ?? 0) || 0;
      if (taxaPercentual === 0) {
        return { taxaPercentual: 0, valorTaxa: 0, parcelas: null, exibe: false, lucroReal: calculos.lucro };
      }
      const valorTaxa = parseFloat((calculos.total * (taxaPercentual / 100)).toFixed(2));
      const lucroReal = parseFloat((calculos.lucro - valorTaxa).toFixed(2));
      return { taxaPercentual, valorTaxa, parcelas: null, exibe: true, lucroReal };
    }

    if (!isCredito && !isDebito) {
      return { taxaPercentual: 0, valorTaxa: 0, parcelas: null, exibe: false, lucroReal: calculos.lucro };
    }

    let chave, numParcelas;
    if (isDebito) {
      chave = "debito";
      numParcelas = null;
    } else {
      numParcelas = parcelas || 1;
      chave = `credito_${numParcelas}`;
    }

    const taxaPercentual = parseFloat(taxas?.[chave] ?? TAXAS_DEFAULT[chave] ?? 0) || 0;
    const valorTaxa = parseFloat((calculos.total * (taxaPercentual / 100)).toFixed(2));
    /* Taxa é custo operacional — deduz diretamente do lucro */
    const lucroReal = parseFloat((calculos.lucro - valorTaxa).toFixed(2));

    return { taxaPercentual, valorTaxa, parcelas: numParcelas, exibe: true, lucroReal };
  }, [formaPgto, parcelas, taxas, calculos.total, calculos.lucro]);

  /* ── Sinal — cálculo isolado, não toca em calculos ── */
  const sinalInfo = useMemo(() => {
    if (formaPgto !== "Sinal") return { ativo: false, valorPagoNum: 0, valorRestante: 0 };
    const valorPagoNum = parseFloat(String(valorSinal).replace(",", ".")) || 0;
    const valorRestante = parseFloat((calculos.total - valorPagoNum).toFixed(2));
    return { ativo: true, valorPagoNum, valorRestante };
  }, [formaPgto, valorSinal, calculos.total]);

  const validar = () => {
    const e = {};
    if (!clienteSearch.trim()) e.cliente = "Informe o cliente.";
    else if (!clienteIdSel) e.cliente = "Selecione um cliente cadastrado da lista.";
    if (!formaPgto) e.formaPgto = "Selecione a forma de pagamento.";
    /* Validações exclusivas do Sinal */
    if (formaPgto === "Sinal") {
      if (!sinalInfo.valorPagoNum || sinalInfo.valorPagoNum <= 0)
        e.valorSinal = "Informe o valor do sinal (maior que zero).";
      else if (sinalInfo.valorPagoNum >= calculos.total)
        e.valorSinal = "O sinal deve ser menor que o total da venda.";
      if (!dataVencSinal)
        e.dataVencSinal = "Data de vencimento do restante é obrigatória.";
    }
    setErros(e);
    return Object.keys(e).length === 0;
  };

  /* Monta o payload da venda — usado tanto em handleSalvar quanto no onPago do QR Pix.
     Retorna null se a validação falhar (não deve ocorrer quando chamado via onPago,
     pois validar() já foi executado antes de abrir o QR). */
  const buildPayload = () => {
    const base = {
      cliente: clienteSearch.trim(),
      clienteId: clienteIdSel || null,
      data: new Date(dataVenda + "T12:00:00"),
      vendedor:   vendedor.trim(),
      vendedorId: vendedorIdSel || "",
      vendedorCargo: vendedorCargo.trim(),
      formaPagamento: formaPgto,
      observacao: observacao.trim(),
      tipo,
      total: calculos.total,
      subtotal: calculos.subtotal,
      descontos: calculos.descontos,
      custoTotal: calculos.custo,
      lucroEstimado: taxaInfo.lucroReal,
      parcelas:       taxaInfo.parcelas,
      taxaPercentual: taxaInfo.taxaPercentual,
      valorTaxa:      taxaInfo.valorTaxa,
      valorPago:      sinalInfo.ativo ? sinalInfo.valorPagoNum  : null,
      valorRestante:  sinalInfo.ativo ? sinalInfo.valorRestante : null,
      dataVencSinal:  sinalInfo.ativo ? dataVencSinal           : null,
      statusPagamento: sinalInfo.ativo
        ? (sinalInfo.valorPagoNum > 0 ? "parcial" : "pendente")
        : "recebido",
      valorRecebido: sinalInfo.ativo
        ? sinalInfo.valorPagoNum
        : calculos.total,
    };
    base.itens = itens.map(i => ({
      produtoId: i.produtoId || null,
      nome: i.nome,
      qtd: parseInt(i.qtd) || 1,
      preco: parseFloat(i.preco) || 0,
      custo: parseFloat(i.custo) || 0,
      desconto: parseFloat(i.desconto) || 0,
      tipo,
    }));
    return base;
  };

  const handleSalvar = async () => {
    if (!validar() || isSaving) return;
    setIsSaving(true);
    setSalvando(true);

    const payload = buildPayload();

    /* ── Validação de estoque (apenas produtos, não serviços) ── */
    if (tipo === "produto") {
      const itensInsuficientes = [];
      for (const item of payload.itens) {
        if (!item.produtoId) continue;
        // Busca o produto na lista local (já carregada do Firestore via onSnapshot)
        const prod = produtos.find(p => p.id === item.produtoId);
        const estoqueAtual = prod?.estoque ?? prod?.qtd ?? 0;
        const qtdPedida    = item.qtd || 1;
        // Para edição, devolve o estoque do item antigo antes de comparar
        let estoqueEfetivo = estoqueAtual;
        if (isEdit && venda?.itens) {
          const itemAntigo = venda.itens.find(a => a.produtoId === item.produtoId);
          if (itemAntigo) estoqueEfetivo = estoqueAtual + (itemAntigo.qtd || 1);
        }
        if (qtdPedida > estoqueEfetivo) {
          itensInsuficientes.push({ nome: item.nome || prod?.nome || item.produtoId, qtdPedida, estoqueAtual: estoqueEfetivo });
        }
      }
      if (itensInsuficientes.length > 0) {
        setSalvando(false);
        setIsSaving(false);
        setEstoqueInsuficienteInfo(itensInsuficientes);
        return;
      }
    }

    try {
      await onSave(payload, isEdit ? venda : null);
    } finally {
      setSalvando(false);
      setIsSaving(false);
    }
  };

  /* Autocomplete clientes */
  const clientesFiltrados = useMemo(() => {
    if (!clienteSearch.trim()) return clientes.slice(0, 6);
    const q = clienteSearch.toLowerCase();
    return clientes.filter(c =>
      c.nome?.toLowerCase().includes(q) || c.cpf?.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [clientes, clienteSearch]);

  return (
    <>
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-xl">

        <div className="modal-header">
          <div>
            <div className="modal-title">{isEdit ? `Editando ${venda.id}` : "Nova Venda"}</div>
            <div className="modal-sub">{isEdit ? "Altere os dados e salve" : "Registre uma nova venda"}</div>
          </div>
          <button className="modal-close" onClick={onClose}>
            <X size={14} color="var(--text-2)" />
          </button>
        </div>

        <div className="modal-body">

          {/* Tabs tipo */}
          <div className="nv-tabs">
            <button className={`nv-tab ${tipo === "produto" ? "active" : ""}`} onClick={() => setTipo("produto")}>
              <Package size={13} /> Produto
            </button>
            <button className={`nv-tab ${tipo === "servico" ? "active" : ""}`} onClick={() => setTipo("servico")}>
              🎯 Serviço
            </button>
          </div>

          {/* Cabeçalho */}
          <div className="form-row">
            <div className="form-group nv-autocomplete">
              <label className="form-label">
                Cliente <span className="form-label-req">*</span>
              </label>
              <input
                className={`form-input ${erros.cliente ? "err" : ""}`}
                placeholder="Buscar por nome ou CPF..."
                value={clienteSearch}
                onChange={e => { setClienteSearch(e.target.value); setClienteIdSel(null); setClienteAC(true); }}
                onFocus={() => setClienteAC(true)}
                onBlur={() => setTimeout(() => setClienteAC(false), 180)}
                autoComplete="off"
              />
              {erros.cliente && <div className="form-error">{erros.cliente}</div>}
              {clienteAC && (
                <div className="nv-ac-list">
                  {clientesFiltrados.length === 0
                    ? <div className="nv-ac-empty">Nenhum cliente encontrado</div>
                    : clientesFiltrados.map(c => (
                        <div key={c.id} className="nv-ac-item" 
                             onMouseDown={() => { setClienteSearch(c.nome); setClienteIdSel(c.id); setClienteAC(false); }}>
                          <span>{c.nome}</span>
                          <span className="nv-ac-item-sub">{c.cpf || c.telefone || ""}</span>
                        </div>
                      ))
                  }
                </div>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Data da Venda</label>
              <input
                type="date"
                className="form-input"
                value={dataVenda}
                onChange={e => setDataVenda(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Vendedor</label>
              {isVendedorCargo ? (
                /* Vendedor só pode criar no próprio nome — campo bloqueado */
                <input
                  className="form-input"
                  value={vendedor}
                  disabled
                  style={{ opacity: 0.6, cursor: "not-allowed" }}
                />
              ) : podeEscolherVendedor && vendedores?.length > 0 ? (
                <select className="form-input" value={vendedor} onChange={e => {
                  const nome = e.target.value;
                  setVendedor(nome);
                  const found = vendedores.find(v => (v.nome || v) === nome);
                  setVendedorIdSel(found?.id || "");
                  setVendedorCargo(found?.cargo || "");
                }}>
                  <option value="">— Nenhum / Não informado —</option>
                  {vendedores.map(v => (
                    <option key={v.id || v} value={v.nome || v}>{v.nome || v}</option>
                  ))}
                </select>
              ) : (
                <input
                  className="form-input"
                  placeholder="Nome do vendedor..."
                  value={vendedor}
                  onChange={e => setVendedor(e.target.value)}
                />
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Forma de Pagamento <span className="form-label-req">*</span></label>
              <select 
                className={`form-input ${erros.formaPgto ? "err" : ""}`} 
                value={formaPgto} 
                onChange={e => {
                  setFormaPgto(e.target.value);
                  setParcelas(1);
                  setValorSinal("");
                  setDataVencSinal("");
                }}
              >
                <option value="">— Selecionar —</option>
                {FORMAS_PAGAMENTO.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
              {erros.formaPgto && <div className="form-error">{erros.formaPgto}</div>}

              {/* Seletor de parcelas — aparece somente para Cartão de Crédito */}
              {formaPgto === "Cartão de Crédito" && (
                <div style={{ marginTop: 10 }}>
                  <div className="form-label" style={{ marginBottom: 6 }}>Parcelas</div>
                  <div className="nv-parcelas-wrap">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(n => {
                      const chave = `credito_${n}`;
                      const taxa  = parseFloat(taxas?.[chave] ?? TAXAS_DEFAULT[chave] ?? 0);
                      return (
                        <button
                          key={n}
                          type="button"
                          className={`nv-parcela-btn ${parcelas === n ? "active" : ""}`}
                          onClick={() => setParcelas(n)}
                        >
                          {n}x <span style={{ opacity: 0.7, fontSize: 10 }}>({taxa}%)</span>
                        </button>
                      );
                    })}
                  </div>
                  {taxaInfo.taxaPercentual > 0 && (
                    <div className="nv-taxa-info">
                      Taxa de <strong>{taxaInfo.taxaPercentual}%</strong> = <strong>{fmtR$(taxaInfo.valorTaxa)}</strong> sobre o total
                    </div>
                  )}
                </div>
              )}

              {/* Campos do Sinal — só para pagamento "Sinal" */}
              {formaPgto === "Sinal" && (
                <div style={{ marginTop: 12 }}>
                  <div className="form-row" style={{ marginBottom: 0 }}>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">
                        Valor do Sinal (R$) <span className="form-label-req">*</span>
                      </label>
                      <input
                        type="number" min="0.01" step="0.01"
                        className={`form-input ${erros.valorSinal ? "err" : ""}`}
                        placeholder="0,00"
                        value={valorSinal}
                        onChange={e => { setValorSinal(e.target.value); setErros(ev => ({ ...ev, valorSinal: "" })); }}
                      />
                      {erros.valorSinal && <div className="form-error">{erros.valorSinal}</div>}
                    </div>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">
                        Vencimento do Restante <span className="form-label-req">*</span>
                      </label>
                      <input
                        type="date"
                        className={`form-input ${erros.dataVencSinal ? "err" : ""}`}
                        value={dataVencSinal}
                        onChange={e => { setDataVencSinal(e.target.value); setErros(ev => ({ ...ev, dataVencSinal: "" })); }}
                      />
                      {erros.dataVencSinal && <div className="form-error">{erros.dataVencSinal}</div>}
                    </div>
                  </div>

                  {/* Resumo do sinal em tempo real */}
                  {sinalInfo.valorPagoNum > 0 && sinalInfo.valorPagoNum < calculos.total && (
                    <div className="nv-sinal-box">
                      <div className="nv-sinal-row">
                        <span>Total da venda</span>
                        <span style={{ fontFamily: "Sora, sans-serif", fontWeight: 600, color: "var(--text)" }}>
                          {fmtR$(calculos.total)}
                        </span>
                      </div>
                      <div className="nv-sinal-row">
                        <span>Sinal (recebido agora)</span>
                        <span style={{ color: "var(--green)", fontFamily: "Sora, sans-serif", fontWeight: 600 }}>
                          {fmtR$(sinalInfo.valorPagoNum)}
                        </span>
                      </div>
                      <div className="nv-sinal-row">
                        <span style={{ fontWeight: 600, color: "var(--text)" }}>Restante (A Receber)</span>
                        <span className="nv-sinal-restante">{fmtR$(sinalInfo.valorRestante)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="nv-section-sep" />

          {/* Itens da venda */}
          <>
              <div className="nv-items-header">
                <span className="nv-items-label">Itens da Venda</span>
                <button className="nv-add-item-btn" onClick={adicionarItem}>
                  <Plus size={12} /> Adicionar item
                </button>
              </div>

              {itens.map((item, idx) => (
                <div key={idx} className="nv-item-row">
                  <div style={{ position: "relative" }}>
                    <div className="nv-item-field-label">
                      {tipo === "servico" ? "Serviço" : "Produto"}
                    </div>
                    <input
                      className="form-input"
                      placeholder={`Buscar ${tipo === "servico" ? "serviço" : "produto"}...`}
                      value={itemSearches[idx] || ""}
                      onChange={e => {
                        const ns = [...itemSearches];
                        ns[idx] = e.target.value;
                        setItemSearches(ns);
                        /* Ao redigitar, desvincula o item do catálogo —
                           o usuário precisa selecionar novamente para bloquear o preço */
                        const novo = [...itens];
                        novo[idx] = { ...novo[idx], nome: e.target.value, produtoId: "" };
                        setItens(novo);
                        setItemAC(idx);
                      }}
                      onFocus={() => setItemAC(idx)}
                      onBlur={() => setTimeout(() => setItemAC(null), 180)}
                      autoComplete="off"
                    />
                    {itemAC === idx && (
                      <div className="nv-ac-list">
                        {catalogoFiltrado(itemSearches[idx] || "").length === 0
                          ? <div className="nv-ac-empty">Nenhum item encontrado</div>
                          : catalogoFiltrado(itemSearches[idx] || "").map(p => (
                              <div 
                                key={p.id} 
                                className="nv-ac-item" 
                                onMouseDown={() => selecionarProduto(idx, p)}
                              >
                                <span>{p.nome}</span>
                                <span className="nv-ac-item-sub">{fmtR$(p.preco || 0)}</span>
                              </div>
                            ))
                        }
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="nv-item-field-label">Qtd</div>
                    <input
                      type="number" min="1"
                      className="form-input"
                      value={item.qtd}
                      onChange={e => atualizarItem(idx, "qtd", e.target.value)}
                    />
                  </div>

                  <div>
                    <div className="nv-item-field-label">
                      Preço Unit. (R$)
                      {item.produtoId && (
                        <span
                          title="Valor definido pelo cadastro — não editável"
                          style={{ marginLeft: 5, fontSize: 10, color: "var(--text-3)", verticalAlign: "middle" }}
                        >🔒</span>
                      )}
                    </div>
                    <input
                      type="number" min="0" step="0.01"
                      className="form-input"
                      value={item.preco}
                      readOnly={!!item.produtoId}
                      style={item.produtoId
                        ? { opacity: 0.6, cursor: "not-allowed", background: "var(--s3)", userSelect: "none" }
                        : {}}
                      onChange={e => !item.produtoId && atualizarItem(idx, "preco", e.target.value)}
                    />
                  </div>

                  <div>
                    <div className="nv-item-field-label">
                      Custo Unit. (R$)
                      {item.produtoId && (
                        <span
                          title="Valor definido pelo cadastro — não editável"
                          style={{ marginLeft: 5, fontSize: 10, color: "var(--text-3)", verticalAlign: "middle" }}
                        >🔒</span>
                      )}
                    </div>
                    <input
                      type="number" min="0" step="0.01"
                      className="form-input"
                      value={item.custo}
                      readOnly={!!item.produtoId}
                      style={item.produtoId
                        ? { opacity: 0.6, cursor: "not-allowed", background: "var(--s3)", userSelect: "none" }
                        : {}}
                      onChange={e => !item.produtoId && atualizarItem(idx, "custo", e.target.value)}
                    />
                  </div>

                  <div>
                    <div className="nv-item-field-label">Desconto (R$)</div>
                    <input
                      type="number" min="0" step="0.01"
                      className="form-input"
                      value={item.desconto}
                      onChange={e => atualizarItem(idx, "desconto", e.target.value)}
                    />
                  </div>

                  <button 
                    className="nv-item-remove" 
                    onClick={() => removerItem(idx)} 
                    disabled={itens.length === 1}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
            </>

          {/* Totais */}
          <div className="nv-totals-bar">
            <div className="nv-total-cell">
              <div className="nv-total-label">Subtotal</div>
              <div className="nv-total-val" style={{ color: "var(--text)" }}>{fmtR$(calculos.subtotal)}</div>
            </div>
            <div className="nv-total-cell">
              <div className="nv-total-label">Descontos</div>
              <div className="nv-total-val" style={{ color: "var(--red)" }}>{fmtR$(calculos.descontos)}</div>
            </div>
            <div className="nv-total-cell">
              <div className="nv-total-label">Custo Total</div>
              <div className="nv-total-val" style={{ color: "var(--red)" }}>{fmtR$(calculos.custo)}</div>
            </div>
            {taxaInfo.exibe && (
              <div className="nv-total-cell">
                <div className="nv-total-label">Taxa {formaPgto === "Pix" ? "PIX" : "Cartão"} ({taxaInfo.taxaPercentual}%)</div>
                <div className="nv-total-val" style={{ color: "var(--red)" }}>{fmtR$(taxaInfo.valorTaxa)}</div>
              </div>
            )}
            <div className="nv-total-cell">
              <div className="nv-total-label">Total</div>
              <div className="nv-total-val" style={{ color: "var(--green)" }}>{fmtR$(calculos.total)}</div>
            </div>
            <div className="nv-total-cell">
              <div className="nv-total-label">Lucro Est.</div>
              <div className="nv-total-val" style={{ color: "var(--gold)" }}>{fmtR$(taxaInfo.lucroReal)}</div>
            </div>
          </div>

          <div className="nv-section-sep" />

          {/* Observação */}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Observação da Venda</label>
            <textarea
              className="form-input"
              style={{ resize: "vertical", minHeight: 70 }}
              placeholder="Ex: Cliente pediu entrega..."
              value={observacao}
              onChange={e => setObservacao(e.target.value)}
            />
          </div>

        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>

          {/* Botão "Gerar QrCode" — só aparece se Pix e não for edição */}
          {formaPgto === "Pix" && !isEdit && (
            <button
              className="btn-pix-qr"
              onClick={() => {
                if (!validar()) return;
                setShowQrPix(true);
              }}
              disabled={salvando}
            >
              <QrCode size={15} />
              Gerar QrCode
            </button>
          )}

          <button className="btn-primary" onClick={handleSalvar} disabled={salvando}>
            {salvando ? "Salvando..." : isEdit ? "Salvar Alterações" : "✓ Finalizar Venda"}
          </button>
        </div>

      </div>
    </div>

    {estoqueInsuficienteInfo && (
      <ModalEstoqueInsuficiente
        itensInsuficientes={estoqueInsuficienteInfo}
        onClose={() => setEstoqueInsuficienteInfo(null)}
      />
    )}

    {/* Modal QR Pix — aparece por cima de tudo */}
    {showQrPix && (
      <ModalQrPixVendas
        valor={calculos.total}
        descricao={`Venda — ${itens.length} item(ns) — ${clienteSearch || "Cliente"}`}
        tenantUid={uid}
        onPago={async () => {
          /* Constrói payload diretamente — não chama handleSalvar para evitar double-save.
             isSaving pode ser false neste momento se o primeiro ciclo já terminou. */
          setShowQrPix(false);
          setSalvando(true);
          setIsSaving(true);
          try {
            const payload = buildPayload();
            if (payload) await onSave(payload, null);
          } finally {
            setSalvando(false);
            setIsSaving(false);
          }
        }}
        onClose={() => setShowQrPix(false)}
      />
    )}
  </>
  );
}

/* ══════════════════════════════════════════════════
   MODAL: Detalhe de Venda (clique na linha)
   ══════════════════════════════════════════════════ */
function ModalDetalheVenda({ venda, empresa, onClose, onEditar, onCancelar, onExcluirDef, isAdmin }) {
  if (!venda) return null;
  const itens = venda.itens || [];

  const subtotal   = itens.reduce((s, i) => s + (i.preco || 0) * (i.qtd || 1), 0);
  const descontos  = itens.reduce((s, i) => s + (i.desconto || 0), 0);
  const custoTotal = itens.reduce((s, i) => s + (i.custo || 0) * (i.qtd || 1), 0);
  const total      = typeof venda.total === "number" ? venda.total : subtotal - descontos;
  const lucro      = total - custoTotal;

  return (
    <div className="modal-overlay modal-overlay-top" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-lg">

        <div className="modal-header">
          <div>
            <div className="modal-title" style={{ color: "var(--gold)" }}>{venda.id}</div>
            <div className="modal-sub">Detalhes da venda</div>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {onEditar && (
              <button className="btn-icon btn-icon-edit" onClick={() => onEditar(venda)} title="Editar">
                <Edit2 size={13} />
              </button>
            )}
            {onCancelar && (
              <button className="btn-icon btn-icon-cancel" onClick={() => onCancelar(venda)} title="Cancelar venda">
                <Ban size={13} />
              </button>
            )}
            {isAdmin && onExcluirDef && (
              <button className="btn-icon btn-icon-del" onClick={() => onExcluirDef(venda)} title="Excluir permanentemente">
                <Trash2 size={13} />
              </button>
            )}
            <button className="modal-close" onClick={onClose}>
              <X size={14} color="var(--text-2)" />
            </button>
          </div>
        </div>

        <div className="modal-body">

          {/* Meta cards */}
          <div className="dv-meta">
            <div className="dv-meta-card">
              <div className="dv-meta-label">Cliente</div>
              <div className="dv-meta-val">{venda.cliente || "—"}</div>
            </div>
            <div className="dv-meta-card">
              <div className="dv-meta-label">Data</div>
              <div className="dv-meta-val">{fmtData(venda.data)}</div>
            </div>
            <div className="dv-meta-card">
              <div className="dv-meta-label">Pagamento</div>
              <div className="dv-meta-val">
                {venda.formaPagamento || "—"}
                {venda.parcelas > 1 && (
                  <span style={{ marginLeft: 6, fontSize: 11, color: "var(--gold)" }}>
                    {venda.parcelas}x
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Taxa — exibe somente se existir */}
          {venda.valorTaxa > 0 && (
            <div className="dv-meta" style={{ gridTemplateColumns: "1fr 1fr", marginTop: -6 }}>
              <div className="dv-meta-card">
                <div className="dv-meta-label">
                  Taxa {venda.formaPagamento === "Pix" ? "PIX" : "Cartão"} ({venda.taxaPercentual}%)
                </div>
                <div className="dv-meta-val" style={{ color: "var(--red)" }}>{fmtR$(venda.valorTaxa)}</div>
              </div>
              {venda.parcelas > 1 && (
                <div className="dv-meta-card">
                  <div className="dv-meta-label">Valor por Parcela</div>
                  <div className="dv-meta-val">{fmtR$(venda.total / venda.parcelas)}</div>
                </div>
              )}
            </div>
          )}

          {venda.vendedor && (
            <div className="dv-meta" style={{ gridTemplateColumns: "1fr", marginTop: -6 }}>
              <div className="dv-meta-card">
                <div className="dv-meta-label">Vendedor</div>
                <div className="dv-meta-val">{venda.vendedor}</div>
              </div>
            </div>
          )}

          {venda.observacao && (
            <div className="dv-meta-obs" style={{ marginTop: 6 }}>
              <div className="dv-meta-label" style={{ marginBottom: 4 }}>Observação</div>
              <div style={{ fontSize: 13, color: "var(--text-2)" }}>{venda.observacao}</div>
            </div>
          )}

          {/* Botão imprimir */}
          <button className="dv-imprimir" onClick={() => imprimirRecibo(venda, empresa)}>
            <Printer size={13} /> Reimprimir Recibo
          </button>

          {/* Tabela de itens */}
          <div className="dv-table">
            <div className="dv-thead">
              <span>PRODUTO / SERVIÇO</span>
              <span style={{ textAlign: "center" }}>QTD</span>
              <span style={{ textAlign: "right" }}>PREÇO UNIT.</span>
              <span style={{ textAlign: "right" }}>CUSTO UNIT.</span>
              <span style={{ textAlign: "right" }}>DESCONTO</span>
              <span style={{ textAlign: "right" }}>TOTAL ITEM</span>
            </div>
            {itens.length === 0 ? (
              <div style={{ padding: 18, textAlign: "center", color: "var(--text-3)", fontSize: 12 }}>
                Nenhum item nesta venda.
              </div>
            ) : itens.map((item, i) => {
              const totalItem = (item.preco || 0) * (item.qtd || 1) - (item.desconto || 0);
              return (
                <div key={i} className="dv-trow">
                  <span className="dv-nome">
                    {item.tipo === "servico" ? "🎯" : <Package size={11} color="var(--text-3)" />}
                    {item.nome || item.produto || "—"}
                  </span>
                  <span style={{ textAlign: "center" }}>{item.qtd || 1}</span>
                  <span style={{ textAlign: "right" }}>{fmtR$(item.preco)}</span>
                  <span style={{ textAlign: "right", color: "var(--red)" }}>{fmtR$(item.custo)}</span>
                  <span style={{ textAlign: "right" }}>{item.desconto ? fmtR$(item.desconto) : "—"}</span>
                  <span style={{ textAlign: "right", color: "var(--green)", fontFamily: "Sora, sans-serif", fontWeight: 500 }}>
                    {fmtR$(totalItem)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Totais */}
          <div className="dv-totals">
            <div className="dv-total-cell">
              <div className="dv-total-label">Subtotal</div>
              <div className="dv-total-val" style={{ color: "var(--text)" }}>{fmtR$(subtotal)}</div>
            </div>
            <div className="dv-total-cell">
              <div className="dv-total-label">Descontos</div>
              <div className="dv-total-val" style={{ color: "var(--red)" }}>{fmtR$(descontos)}</div>
            </div>
            <div className="dv-total-cell">
              <div className="dv-total-label">Custo Total</div>
              <div className="dv-total-val" style={{ color: "var(--red)" }}>{fmtR$(custoTotal)}</div>
            </div>
            {venda.valorTaxa > 0 && (
              <div className="dv-total-cell">
                <div className="dv-total-label">
                  Taxa {venda.formaPagamento === "Pix" ? "PIX" : "Cartão"} ({venda.taxaPercentual}%)
                </div>
                <div className="dv-total-val" style={{ color: "var(--red)" }}>{fmtR$(venda.valorTaxa)}</div>
              </div>
            )}
            <div className="dv-total-cell">
              <div className="dv-total-label">Total</div>
              <div className="dv-total-val" style={{ color: "var(--green)" }}>{fmtR$(total)}</div>
            </div>
            {/* Sinal: mostrar o que foi recebido e o que falta */}
            {venda.formaPagamento === "Sinal" && venda.valorPago != null && (
              <>
                <div className="dv-total-cell">
                  <div className="dv-total-label">Sinal Recebido</div>
                  <div className="dv-total-val" style={{ color: "var(--green)" }}>{fmtR$(venda.valorPago)}</div>
                </div>
                <div className="dv-total-cell">
                  <div className="dv-total-label">A Receber</div>
                  <div className="dv-total-val" style={{ color: "var(--blue, #5b8ef0)" }}>{fmtR$(venda.valorRestante)}</div>
                </div>
              </>
            )}
            <div className="dv-total-cell">
              <div className="dv-total-label">Lucro Est.</div>
              {/* lucroEstimado já tem a taxa deduzida quando salvo pela nova lógica */}
              <div className="dv-total-val" style={{ color: "var(--gold)" }}>
                {fmtR$(typeof venda.lucroEstimado === "number" ? venda.lucroEstimado : lucro)}
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}


/* ══════════════════════════════════════════════════
   MODAL: Confirmar Cancelamento de Venda
   ══════════════════════════════════════════════════ */
/* Remove do historicoPagamentos o recebimento de mesmo valor (o mais recente),
   para o pagamento revertido não continuar contando como entrada. */
function removerPagamentoHistorico(historico, valor) {
  if (!Array.isArray(historico) || historico.length === 0) return null;
  const novo = [...historico];
  for (let i = novo.length - 1; i >= 0; i--) {
    if (Math.abs(Number(novo[i]?.valor || 0) - Number(valor || 0)) < 0.01) {
      novo.splice(i, 1);
      return novo;
    }
  }
  return novo;
}

function ModalCancelarVenda({ venda, onConfirm, onClose }) {
  const [cancelando, setCancelando] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  const handleConfirm = async () => {
    setCancelando(true);
    await onConfirm();
    if (mountedRef.current) setCancelando(false);
  };

  return (
    <div className="modal-overlay modal-overlay-top" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-md">
        <div className="modal-header">
          <div className="modal-title">Cancelar Venda</div>
          <button className="modal-close" onClick={onClose}>
            <X size={14} color="var(--text-2)" />
          </button>
        </div>
        <div className="confirm-body">
          <div className="confirm-icon">🚫</div>
          <p>
            Deseja cancelar a venda <strong>{venda?.id}</strong>?<br />
            <span style={{ color: "var(--gold)", fontSize: 12 }}>
              O estoque dos produtos será restaurado automaticamente.
            </span><br />
            <span style={{ fontSize: 12 }}>
              A venda ficará salva no histórico com status <strong>Cancelada</strong>.
            </span>
          </p>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Voltar</button>
          <button className="btn-warning" onClick={handleConfirm} disabled={cancelando}>
            {cancelando ? "Cancelando..." : <><Ban size={13} /> Cancelar Venda</>}
          </button>
        </div>
      </div>
    </div>
  );
}


/* ══════════════════════════════════════════════════
   MODAL: Excluir Venda Definitivamente (admin only)
   ══════════════════════════════════════════════════ */
function ModalExcluirVenda({ venda, onConfirm, onClose }) {
  const [excluindo, setExcluindo] = useState(false);
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  const handleConfirm = async () => {
    setExcluindo(true);
    await onConfirm();
    if (mountedRef.current) setExcluindo(false);
  };

  return (
    <div className="modal-overlay modal-overlay-top" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-md">
        <div className="modal-header">
          <div>
            <div className="modal-title" style={{ color: "var(--red)" }}>Excluir Venda</div>
            <div className="modal-sub">Ação irreversível — somente Admin</div>
          </div>
          <button className="modal-close" onClick={onClose}>
            <X size={14} color="var(--text-2)" />
          </button>
        </div>
        <div className="confirm-body">
          <div className="confirm-icon">⚠️</div>
          <p style={{ marginBottom: 14 }}>
            Excluir essa venda irá apagar todo o histórico dela, talvez seja melhor apenas cancelar.
          </p>
          <p>
            Tem certeza que quer excluir a venda <strong>{venda?.id}</strong>?
          </p>
          <div style={{
            marginTop: 14, padding: "10px 14px",
            background: "var(--red-d)", border: "1px solid rgba(224,82,82,.2)",
            borderRadius: 10, fontSize: 12, color: "var(--red)", textAlign: "left",
          }}>
            <strong>Esta ação não pode ser desfeita.</strong><br />
            O documento da venda será apagado permanentemente do banco de dados.
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>Cancelar</button>
          <button className="btn-danger" onClick={handleConfirm} disabled={excluindo}>
            {excluindo ? "Excluindo..." : <><Trash2 size={13} /> Excluir Permanentemente</>}
          </button>
        </div>
      </div>
    </div>
  );
}



/* ══════════════════════════════════════════════════
   MODAL: Estoque Insuficiente
   ══════════════════════════════════════════════════ */
function ModalEstoqueInsuficiente({ itensInsuficientes, onClose }) {
  return (
    <div className="modal-overlay modal-overlay-top" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box modal-box-md">
        <div className="modal-header">
          <div>
            <div className="modal-title" style={{ color: "var(--red)" }}>Estoque Insuficiente</div>
            <div className="modal-sub">Não foi possível concluir a venda</div>
          </div>
          <button className="modal-close" onClick={onClose}>
            <X size={14} color="var(--text-2)" />
          </button>
        </div>
        <div className="modal-body">
          <div style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.6, marginBottom: 4 }}>
            Os seguintes produtos não possuem estoque suficiente para essa venda:
          </div>
          <div className="estoque-ins-list">
            {itensInsuficientes.map((item, i) => (
              <div key={i} className="estoque-ins-item">
                <span className="estoque-ins-nome">{item.nome}</span>
                <div className="estoque-ins-qtds">
                  <span className="estoque-ins-badge solicitado">Pedido: {item.qtdPedida}</span>
                  <span className="estoque-ins-badge disponivel">Disponível: {item.estoqueAtual}</span>
                </div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 16, fontSize: 12, color: "var(--text-3)" }}>
            Ajuste as quantidades ou reponha o estoque antes de finalizar a venda.
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn-primary" onClick={onClose}>
            OK — Voltar para a Venda
          </button>
        </div>
      </div>
    </div>
  );
}


// ---------------------------------------------------------------------------
// Permissões por cargo
// ---------------------------------------------------------------------------
const PERMISSOES_VENDAS = {
  admin:       { ver: true,  criar: true,  editar: true,  cancelar: true,  excluir: true  },
  financeiro:  { ver: true,  criar: false, editar: false, cancelar: false, excluir: false },
  comercial:   { ver: true,  criar: true,  editar: true,  cancelar: true,  excluir: false },
  operacional: { ver: true,  criar: false, editar: false, cancelar: false, excluir: false },
  vendedor:    { ver: true,  criar: true,  editar: true,  cancelar: true,  excluir: false },
  compras:     { ver: false, criar: false, editar: false, cancelar: false, excluir: false },
  suporte:     { ver: false, criar: false, editar: false, cancelar: false, excluir: false },
};
const permVendas = (cargo, acao) => PERMISSOES_VENDAS[cargo]?.[acao] ?? false;

/* ═══════════════════════════════════════
   COMPONENTE PRINCIPAL
   ═══════════════════════════════════════ */
export default function Vendas() {
  // ── Auth via contexto — tenantUid garante acesso correto para convidados ──
  const { user, cargo, tenantUid, vendedorId, vendedorNome, nomeUsuario, isVendedor } = useContext(AuthContext);

  const podeCriar   = permVendas(cargo, "criar");
  const podeEditar  = permVendas(cargo, "editar");
  const podeCancelar = permVendas(cargo, "cancelar");
  const podeExcluir = permVendas(cargo, "excluir"); // apenas admin

  const [vendas, setVendas] = useState([]);
  const [clientes, setClientes]   = useState([]);
  const [produtos, setProdutos]   = useState([]);
  const [servicos, setServicos]   = useState([]);
  const [vendedores, setVendedores] = useState([]);
  /* Taxas de cartão — carregadas uma vez do Firestore, com fallback nos defaults */
  const [taxas, setTaxas]                     = useState(TAXAS_DEFAULT);
  const [configEmpresa, setConfigEmpresa]     = useState(null);

  const [search, setSearch]   = useState("");
  const [period, setPeriod]   = useState("Tudo");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim]       = useState("");
  const [loading, setLoading] = useState(true);

  const [modalNova, setModalNova]       = useState(false);
  const [editando, setEditando]         = useState(null);
  const [detalhe, setDetalhe]           = useState(null);
  const [deletando, setDeletando]       = useState(null); // fluxo de cancelar
  const [excluindoDef, setExcluindoDef] = useState(null); // fluxo de exclusão definitiva (admin)
  const [tab, setTab]                   = useState("ativas");
  const [sortKey, setSortKey]           = useState("data");
  const [sortDir, setSortDir]           = useState("desc");
  const [pdvSortKey, setPdvSortKey]     = useState("data");
  const [pdvSortDir, setPdvSortDir]     = useState("desc");

  /* Atalho "N" → Nova Venda (só neste módulo, só na aba ativas) */
  useEffect(() => {
    const handler = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable) return;
      if (e.key === "n" || e.key === "N") {
        if (tab === "ativas" && podeCriar && !modalNova) {
          e.preventDefault();
          setModalNova(true);
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [tab, podeCriar, modalNova]);

  /* ── Nome real do admin (licencas/{tenantUid}/name) ──
     O AuthContext expõe o email do Firebase Auth como displayName para admins.
     Buscamos o nome correto no Firestore para exibir na coluna Vendedor. */
  const [adminNome, setAdminNome] = useState("");
  useEffect(() => {
    if (cargo !== "admin" || !tenantUid) return;
    getDoc(doc(db, "licencas", tenantUid))
      .then(snap => { if (snap.exists() && snap.data().name) setAdminNome(snap.data().name); })
      .catch(() => {});
  }, [cargo, tenantUid]);

  /* Nome efetivo do vendedor logado — admin usa adminNome, demais usam vendedorNome do contexto */
  const vendedorNomeEfetivo = cargo === "admin"
    ? (adminNome || nomeUsuario || vendedorNome || "")
    : (vendedorNome || nomeUsuario || "");

// Listener dos dados do Firestore (usa tenantUid do contexto)
useEffect(() => {
  if (!tenantUid) {
    setLoading(false);
    return;
  }

  setLoading(true);

  const userRef     = doc(db, "users", tenantUid);
  const vendasCol   = collection(db, "users", tenantUid, "vendas");
  const clientesCol = collection(db, "users", tenantUid, "clientes");
  const produtosCol = collection(db, "users", tenantUid, "produtos");
  const servicosCol = collection(db, "users", tenantUid, "servicos");
  const vendsCol    = collection(db, "users", tenantUid, "vendedores");

  /* Carrega taxas de cartão uma vez (getDoc, não listener — dado estático da sessão) */
  getDoc(doc(db, "users", tenantUid, "config", "geral"))
    .then(snap => {
      if (snap.exists()) {
        const d = snap.data();
        if (d.taxas)               setTaxas(prev => ({ ...TAXAS_DEFAULT, ...d.taxas }));
        if (d.empresa)             setConfigEmpresa(d.empresa);
      }
    })
    .catch(() => { /* mantém os TAXAS_DEFAULT em caso de falha */ });

  const unsub2 = onSnapshot(vendasCol, (snap) => {
    const arr = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    arr.sort((a, b) => {
      const da = a.data?.toDate ? a.data.toDate() : new Date(a.data || 0);
      const db_ = b.data?.toDate ? b.data.toDate() : new Date(b.data || 0);
      return db_ - da;
    });
    setVendas(arr);
    setLoading(false);
  }, fsSnapshotError("Vendas:vendas"));

  const unsub3 = onSnapshot(clientesCol, (snap) => 
    setClientes(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
  fsSnapshotError("Vendas:clientes"));
  const unsub4 = onSnapshot(produtosCol, (snap) => 
    setProdutos(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
  fsSnapshotError("Vendas:produtos"));
  const unsub5 = onSnapshot(servicosCol, (snap) => 
    setServicos(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
  fsSnapshotError("Vendas:servicos"));
  const unsub6 = onSnapshot(vendsCol, (snap) => 
    setVendedores(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
  fsSnapshotError("Vendas:vendedores"));

  return () => {
    unsub2();
    unsub3();
    unsub4();
    unsub5();
    unsub6();
  };
}, [tenantUid]);

  /* ── Criar / Editar venda ── */
  const handleSave = async (payload, vendaExistente) => {
    if (!tenantUid) return;

    if (vendaExistente) {
      /* EDITAR: se produto mudou, restaura estoque antigo e desconta novo.
         IMPORTANTE: verificamos a existência do doc antes de fazer update
         para evitar crash em itens oriundos de orçamento cujo tipo real
         é "servico" mas foi salvo com tipo "produto" na conversão. */
      let erroEstoqueEdit = null;
      try {
        await runTransaction(db, async (tx) => {
        /* ── Coleta todas as refs que precisam de leitura ── */
        const oldEntries = (vendaExistente.itens || [])
          .filter(i => i.produtoId && i.tipo === "produto")
          .map(i => ({ ref: doc(db, "users", tenantUid, "produtos", i.produtoId), qtd: i.qtd || 1 }));

        const newEntries = (payload.itens || [])
          .filter(i => i.produtoId && i.tipo === "produto")
          .map(i => ({ ref: doc(db, "users", tenantUid, "produtos", i.produtoId), qtd: i.qtd || 1 }));

        /* ── TODOS OS READS PRIMEIRO ── */
        const allEntries  = [...oldEntries, ...newEntries];
        const snaps       = await Promise.all(allEntries.map(e => tx.get(e.ref)));

        /* ── VALIDAÇÃO DE ESTOQUE LÍQUIDO (edição) ──
           Calcula o estoque efetivo = atual + devolvido pelos itens antigos
           e verifica se o novo item cabe. Agrupa por produtoId para
           suportar o mesmo produto em múltiplas linhas. */
        const estoqueMap = {}; // produtoId → estoqueEfetivo
        // Inicializa com estoque atual lido do Firestore
        allEntries.forEach((e, i) => {
          const id = e.ref.id;
          if (!(id in estoqueMap) && snaps[i].exists()) {
            estoqueMap[id] = snaps[i].data()?.estoque ?? 0;
          }
        });
        // Adiciona de volta o que será devolvido pelos itens antigos
        oldEntries.forEach(e => {
          if (e.ref.id in estoqueMap) estoqueMap[e.ref.id] += e.qtd;
        });
        // Verifica se os novos itens cabem
        const insuficientesEdit = [];
        newEntries.forEach(e => {
          const id = e.ref.id;
          const disp = estoqueMap[id] ?? 0;
          if (e.qtd > disp) {
            const snap = snaps[allEntries.findIndex(a => a.ref.id === id)];
            const nome = snap?.data()?.nome || id;
            insuficientesEdit.push({ nome, qtdPedida: e.qtd, estoqueAtual: disp });
            // Subtrai mesmo assim para evitar duplicidade de erros se o produto aparecer mais de uma vez
          }
          if (id in estoqueMap) estoqueMap[id] -= e.qtd;
        });
        if (insuficientesEdit.length > 0) {
          throw Object.assign(new Error("ESTOQUE_INSUFICIENTE_EDIT"), { itens: insuficientesEdit });
        }

        /* ── TODOS OS WRITES DEPOIS ── */
        /* Restaura estoque dos itens antigos */
        oldEntries.forEach((e, i) => {
          if (snaps[i].exists()) tx.update(e.ref, { estoque: increment(e.qtd) });
        });
        /* Desconta estoque dos itens novos */
        newEntries.forEach((e, i) => {
          if (snaps[oldEntries.length + i].exists()) tx.update(e.ref, { estoque: increment(-e.qtd) });
        });
        /* Salva a venda */
        tx.set(doc(db, "users", tenantUid, "vendas", vendaExistente.id), payload, { merge: true });
      });
      } catch (errTx) {
        if (errTx.message === "ESTOQUE_INSUFICIENTE_EDIT") {
          // Já bloqueado antes pelo handleSalvar do modal — esta é só a barreira Firestore.
          // Se chegar aqui (raro), exibe alert simples.
          alert("Estoque insuficiente para um ou mais produtos. A venda não foi salva.");
          return;
        }
        fsError(errTx, "Vendas:edicaoTransacao");
        alert("Erro ao salvar a venda. Tente novamente.");
        return;
      }

      /* ── RESET FINANCEIRO ──────────────────────────────────────────────────
         A venda foi alterada (forma de pagamento, valor, etc.).
         Para manter o regime de caixa consistente:
           1. Apaga TODAS as entradas de caixa vinculadas a esta venda
           2. Apaga TODOS os documentos de a_receber vinculados a esta venda
           3. Recria com base no novo payload (igual ao fluxo de venda nova)
         Isso garante que o DRE nunca some valores de estados conflitantes.
      ──────────────────────────────────────────────────────────────────────── */
      const vendaId = vendaExistente.id;

      try {
        /* 1. Apagar entradas de caixa antigas desta venda */
        const caixaSnap = await getDocs(
          query(
            collection(db, "users", tenantUid, "caixa"),
            where("origem", "==", "venda"),
            where("referenciaId", "==", vendaId)
          )
        );
        await Promise.all(caixaSnap.docs.map((d) => deleteDoc(d.ref)));

        /* 2. Apagar documentos de a_receber antigos desta venda */
        const arSnap = await getDocs(
          query(
            collection(db, "users", tenantUid, "a_receber"),
            where("origem", "==", "venda"),
            where("referenciaId", "==", vendaId)
          )
        );
        await Promise.all(arSnap.docs.map((d) => deleteDoc(d.ref)));

        /* 3. Recriar entrada de caixa com base no novo payload */
        const valorParaCaixa = Number(payload.valorRecebido ?? payload.total ?? 0);
        if (valorParaCaixa > 0) {
          await addDoc(collection(db, "users", tenantUid, "caixa"), {
            tipo:           "entrada",
            origem:         "venda",
            referenciaId:   vendaId,
            valor:          valorParaCaixa,
            descricao:      `Venda ${vendaId} — ${payload.cliente || "Consumidor Final"} (editada)`,
            formaPagamento: payload.formaPagamento,
            data:           payload.data || new Date().toISOString(),
            criadoEm:       new Date().toISOString(),
          });
        }

        /* 4. Recriar a_receber se ainda há sinal pendente no novo payload */
        if (payload.formaPagamento === "Sinal" && payload.valorRestante > 0) {
          const now = new Date().toISOString();
          await addDoc(collection(db, "users", tenantUid, "a_receber"), {
            descricao:       "Venda - Pagamento pendente",
            clienteNome:     payload.cliente || "Consumidor Final",
            clienteId:       payload.clienteId || null,
            valorTotal:      payload.valorRestante,
            valorPago:       0,
            valorRestante:   payload.valorRestante,
            dataVencimento:  payload.dataVencSinal,
            status:          "pendente",
            origem:          "venda",
            referenciaId:    vendaId,
            dataCriacao:     now,
            dataAtualizacao: now,
          });
        }
      } catch (errFinanceiro) {
        /* A venda e o estoque já foram atualizados com sucesso.
           Falha isolada no reset financeiro — loga para diagnóstico. */
        fsError(errFinanceiro, "Vendas:resetFinanceiro");
        alert(
          `Venda ${vendaId} atualizada!\n\n` +
          `⚠️ Não foi possível ajustar os lançamentos financeiros automaticamente. ` +
          `Verifique manualmente as entradas de Caixa e A Receber desta venda.`
        );
      }

      await logAction({ tenantUid, nomeUsuario, cargo, acao: LOG_ACAO.EDITAR, modulo: LOG_MODULO.VENDAS, descricao: `Editou Venda ${vendaExistente.id} — ${payload.cliente || "Consumidor Final"}` });
      setEditando(null);
      setDetalhe(null);
      return;
    }

    /* NOVA VENDA */
    /* ── IMPORTANTE: o contador é lido do Firestore DENTRO da transação,
       de forma atômica, para evitar que um estado React desatualizado
       gere um ID já existente e sobrescreva uma venda cancelada. ── */
    let novoId;
    try {
      await runTransaction(db, async (tx) => {
        /* Ler o contador diretamente do Firestore (valor sempre atual) */
        const userSnap = await tx.get(doc(db, "users", tenantUid));
        let currentCnt = userSnap.data()?.vendaIdCnt || 0;

        /* ── PROTEÇÃO ANTI-COLISÃO ─────────────────────────────────────────
           Outros módulos (ex: Mesas) podem usar um contador desatualizado e
           criar uma venda com o mesmo ID que geraríamos agora. Para garantir
           que nunca sobrescrevemos uma venda existente, verificamos se o ID
           candidato já existe no Firestore e avançamos o contador até
           encontrar um slot livre. Isso também corrige automaticamente o
           contador caso ele tenha sido corrompido por outro módulo.
        ─────────────────────────────────────────────────────────────────── */
        let vendaRef;
        let vendaSnap;
        let tentativas = 0;
        do {
          novoId    = gerarIdVenda(currentCnt);
          vendaRef  = doc(db, "users", tenantUid, "vendas", novoId);
          vendaSnap = await tx.get(vendaRef);
          if (vendaSnap.exists()) currentCnt++;
          tentativas++;
          if (tentativas > 200) throw new Error("Não foi possível encontrar um ID disponível para a venda.");
        } while (vendaSnap.exists());

        /* ── Verificar e descontar estoque ── */
        const itensProduto = (payload.itens || []).filter(i => i.produtoId && i.tipo === "produto");
        const prodRefs   = itensProduto.map(i => doc(db, "users", tenantUid, "produtos", i.produtoId));
        const prodSnaps  = await Promise.all(prodRefs.map(r => tx.get(r)));

        /* Valida estoque DENTRO da transação — dado mais fresco do Firestore */
        const insuficientes = [];
        itensProduto.forEach((item, idx) => {
          if (!prodSnaps[idx].exists()) return;
          const estoqueReal = prodSnaps[idx].data()?.estoque ?? 0;
          if ((item.qtd || 1) > estoqueReal) {
            insuficientes.push({ nome: item.nome || item.produtoId, qtdPedida: item.qtd || 1, estoqueAtual: estoqueReal });
          }
        });
        if (insuficientes.length > 0) {
          throw Object.assign(new Error("ESTOQUE_INSUFICIENTE"), { itens: insuficientes });
        }

        /* Descontar estoque */
        itensProduto.forEach((item, idx) => {
          tx.update(prodRefs[idx], { estoque: increment(-(item.qtd || 1)) });
        });
        /* Criar venda no slot confirmadamente livre */
        tx.set(vendaRef, { ...payload, criadoEm: new Date().toISOString() });
        /* Atualizar contador para além do ID recém-usado, corrigindo qualquer
           valor corrompido que outro módulo possa ter deixado para trás. */
        tx.set(doc(db, "users", tenantUid), { vendaIdCnt: currentCnt + 1 }, { merge: true });
      });
    } catch (err) {
      fsError(err, "Vendas:criar");
      if (err.message === "ESTOQUE_INSUFICIENTE") {
        // A validação local pode ter usado dado desatualizado — exibe feedback
        alert("Estoque insuficiente para um ou mais produtos. Recarregue a página e tente novamente.");
        return;
      }
      alert("Erro ao registrar a venda. Tente novamente.");
      return;
    }

    /*
     * ── REGIME DE CAIXA: registrar valor recebido no Caixa ──
     * Apenas o valor efetivamente recebido entra no caixa agora.
     *   - Sinal: somente o valorRecebido (sinal parcial)
     *   - Outros: total da venda (pagamento completo)
     * O DRE usa SOMENTE dados do Caixa como fonte de receita.
     */
    const valorParaCaixa = Number(payload.valorRecebido ?? payload.total ?? 0);
    if (valorParaCaixa > 0) {
      try {
        await addDoc(collection(db, "users", tenantUid, "caixa"), {
          tipo:           "entrada",
          origem:         "venda",
          referenciaId:   novoId,
          valor:          valorParaCaixa,
          descricao:      `Venda ${novoId} — ${payload.cliente || "Consumidor Final"}`,
          formaPagamento: payload.formaPagamento,
          data:           payload.data || new Date().toISOString(),
          criadoEm:       new Date().toISOString(),
        });
      } catch (err) {
        fsError(err, "Vendas:lancarCaixa");
        // A venda existe e é consistente — só o lançamento de caixa falhou.
        // Não exibe alerta aqui para não poluir o fluxo normal.
      }
    }

    /*
     * ── Sinal: criar lançamento em A Receber APÓS a venda ser salva com sucesso ──
     * REGRA CRÍTICA: apenas o valorPago entra como receita da venda.
     * O valorRestante é um direito a receber — não é receita ainda.
     * Nunca criar A Receber antes da venda (evita inconsistência).
     */
    if (payload.formaPagamento === "Sinal" && payload.valorRestante > 0) {
      try {
        const now = new Date().toISOString();
        await addDoc(collection(db, "users", tenantUid, "a_receber"), {
          descricao:       "Venda - Pagamento pendente",
          clienteNome:     payload.cliente || "Consumidor Final",
          clienteId:       payload.clienteId || null,
          valorTotal:      payload.valorRestante,
          valorPago:       0,
          valorRestante:   payload.valorRestante,
          dataVencimento:  payload.dataVencSinal,
          status:          "pendente",
          origem:          "venda",
          referenciaId:    novoId,
          dataCriacao:     now,
          dataAtualizacao: now,
        });
      } catch (err) {
        /*
         * A venda já foi salva. O A Receber falhou — alerta o usuário
         * mas não desfaz a venda (ela existe e é consistente).
         */
        fsError(err, "Vendas:criarAReceber");
        alert(
          `Venda ${novoId} registrada com sucesso!\n\n` +
          `⚠️ Não foi possível criar o lançamento em "A Receber" automaticamente. ` +
          `Crie manualmente o valor de R$ ${payload.valorRestante.toFixed(2).replace(".", ",")} para ${payload.cliente}.`
        );
      }
    }

    /* Imprimir recibo após criar */
    imprimirRecibo({ ...payload, id: novoId }, configEmpresa);
    await logAction({ tenantUid, nomeUsuario, cargo, acao: LOG_ACAO.CRIAR, modulo: LOG_MODULO.VENDAS, descricao: `Criou Venda ${novoId} — ${payload.cliente || "Consumidor Final"} — R$ ${Number(payload.total||0).toFixed(2)}` });
    setModalNova(false);
  };

  /* ── Cancelar venda — marca como cancelada, restaura estoque e remove lançamentos financeiros ── */
  const handleCancelar = async () => {
    if (!tenantUid || !deletando) return;
    const vendaId = deletando.id;

    try {
      /* 1. Marcar como cancelada + restaurar estoque (atômico) */
      await runTransaction(db, async (tx) => {
        /* Lê o doc atual para garantir que ainda não está cancelada (guard contra race condition) */
        const vendaRef  = doc(db, "users", tenantUid, "vendas", vendaId);
        const vendaSnap = await tx.get(vendaRef);
        if (!vendaSnap.exists() || vendaSnap.data()?.status === "cancelada") return;

        const itensComProduto = (deletando.itens || []).filter(i => i.produtoId && i.tipo === "produto");
        const refs = itensComProduto.map(i => doc(db, "users", tenantUid, "produtos", i.produtoId));
        /* Reads first (obrigatório no SDK web modular) */
        if (refs.length > 0) await Promise.all(refs.map(r => tx.get(r)));
        /* Writes after */
        itensComProduto.forEach((item, idx) => {
          tx.update(refs[idx], { estoque: increment(item.qtd || 1) });
        });
        tx.update(vendaRef, {
          status: "cancelada",
          canceladaEm: serverTimestamp(),
          canceladaPor: { uid: user?.uid, nome: nomeUsuario || user?.displayName || user?.email || "—", cargo },
        });
      });
    } catch (err) {
      fsError(err, "Vendas:cancelarTransacao");
      setDeletando(null);
      return;
    }

    /* 2. Remover entradas do Caixa vinculadas a esta venda */
    try {
      const caixaSnap = await getDocs(
        query(
          collection(db, "users", tenantUid, "caixa"),
          where("referenciaId", "==", vendaId),
          where("origem", "==", "venda")
        )
      );
      await Promise.all(caixaSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch (err) {
      fsError(err, "Vendas:cancelarCaixa");
    }

    /* 3. Remover A Receber vinculado a esta venda (origin "venda" — sinal parcial) */
    try {
      const arSnap = await getDocs(
        query(
          collection(db, "users", tenantUid, "a_receber"),
          where("referenciaId", "==", vendaId),
          where("origem", "==", "venda")
        )
      );
      await Promise.all(arSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch (err) {
      fsError(err, "Vendas:cancelarAReceber");
    }

    /* 4. Reverter pagamento no A Receber de mensalidade vinculado a esta venda.
          Vendas sintéticas (tipoVenda === "mensalidade") guardam aReceberDocId
          apontando para o doc de a_receber que foi marcado como pago.
          Ao cancelar a venda, o pagamento deve ser desfeito naquele doc. */
    if (deletando.tipoVenda === "mensalidade" && deletando.aReceberDocId) {
      try {
        const arRef  = doc(db, "users", tenantUid, "a_receber", deletando.aReceberDocId);
        const arSnap = await getDoc(arRef);
        if (arSnap.exists()) {
          const ar             = arSnap.data();
          const valorRevertido = Number(deletando.total || deletando.valorRecebido || 0);
          const histNovo       = removerPagamentoHistorico(ar.historicoPagamentos, valorRevertido);
          const novoValorPago      = Math.max(0, Number(((ar.valorPago || 0) - valorRevertido).toFixed(2)));
          const novoValorRestante  = Math.min(
            Number(ar.valorTotal || 0),
            Number(((ar.valorRestante || 0) + valorRevertido).toFixed(2))
          );
          /* Ao reverter um pagamento, o status nunca deve ser "pago".
             Se novoValorRestante <= 0 é uma anomalia (valorRevertido era 0),
             mantemos "pendente" ou "vencido" como estado seguro. */
          const novoStatus =
            novoValorRestante > 0 && new Date(ar.dataVencimento) < new Date()
              ? "vencido"
              : novoValorRestante > 0
                ? "pendente"
                : "pago"; // só ocorre se valorRevertido era 0 — não muda nada
          await updateDoc(arRef, {
            valorPago:       novoValorPago,
            valorRestante:   novoValorRestante,
            status:          novoStatus,
            dataAtualizacao: new Date().toISOString(),
            ...(histNovo ? { historicoPagamentos: histNovo } : {}),
          });
        }
      } catch (err) {
        fsError(err, "Vendas:cancelarReverteMensalidade");
      }
    }

    await logAction({ tenantUid, nomeUsuario, cargo, acao: LOG_ACAO.EDITAR, modulo: LOG_MODULO.VENDAS, descricao: `Cancelou Venda ${vendaId}` });
    setDeletando(null);
    setDetalhe(null);
  };

  /* ── Excluir venda definitivamente (admin only) — apaga o documento e todo histórico ── */
  const handleExcluirDefinitivo = async () => {
    if (!tenantUid || !excluindoDef) return;
    const vendaId = excluindoDef.id;

    try {
      /* 1. Deletar venda + restaurar estoque (atômico) */
      await runTransaction(db, async (tx) => {
        const vendaRef  = doc(db, "users", tenantUid, "vendas", vendaId);
        const vendaSnap = await tx.get(vendaRef);
        if (!vendaSnap.exists()) return; // já excluída — não restaura estoque

        const itensComProduto = (excluindoDef.itens || []).filter(i => i.produtoId && i.tipo === "produto");
        const refs = itensComProduto.map(i => doc(db, "users", tenantUid, "produtos", i.produtoId));
        /* Reads first (obrigatório no SDK web modular) */
        if (refs.length > 0) await Promise.all(refs.map(r => tx.get(r)));
        /* Writes after */
        itensComProduto.forEach((item, idx) => {
          tx.update(refs[idx], { estoque: increment(item.qtd || 1) });
        });
        tx.delete(vendaRef);
      });
    } catch (err) {
      fsError(err, "Vendas:excluirTransacao");
      setExcluindoDef(null);
      return;
    }

    /* 2. Remover entradas do Caixa vinculadas a esta venda */
    try {
      const caixaSnap = await getDocs(
        query(
          collection(db, "users", tenantUid, "caixa"),
          where("referenciaId", "==", vendaId),
          where("origem", "==", "venda")
        )
      );
      await Promise.all(caixaSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch (err) {
      fsError(err, "Vendas:excluirCaixa");
    }

    /* 3. Remover A Receber vinculado a esta venda (origin "venda" — sinal parcial) */
    try {
      const arSnap = await getDocs(
        query(
          collection(db, "users", tenantUid, "a_receber"),
          where("referenciaId", "==", vendaId),
          where("origem", "==", "venda")
        )
      );
      await Promise.all(arSnap.docs.map((d) => deleteDoc(d.ref)));
    } catch (err) {
      fsError(err, "Vendas:excluirAReceber");
    }

    /* 4. Reverter pagamento no A Receber de mensalidade vinculado a esta venda.
          Mesmo comportamento de handleCancelar: desfaz o pagamento no doc original
          para que a mensalidade volte a aparecer como pendente/vencida em A Receber. */
    if (excluindoDef.tipoVenda === "mensalidade" && excluindoDef.aReceberDocId) {
      try {
        const arRef  = doc(db, "users", tenantUid, "a_receber", excluindoDef.aReceberDocId);
        const arSnap = await getDoc(arRef);
        if (arSnap.exists()) {
          const ar             = arSnap.data();
          const valorRevertido = Number(excluindoDef.total || excluindoDef.valorRecebido || 0);
          const histNovo       = removerPagamentoHistorico(ar.historicoPagamentos, valorRevertido);
          const novoValorPago      = Math.max(0, Number(((ar.valorPago || 0) - valorRevertido).toFixed(2)));
          const novoValorRestante  = Math.min(
            Number(ar.valorTotal || 0),
            Number(((ar.valorRestante || 0) + valorRevertido).toFixed(2))
          );
          const novoStatus =
            novoValorRestante > 0 && new Date(ar.dataVencimento) < new Date()
              ? "vencido"
              : novoValorRestante > 0
                ? "pendente"
                : "pago";
          await updateDoc(arRef, {
            valorPago:       novoValorPago,
            valorRestante:   novoValorRestante,
            status:          novoStatus,
            dataAtualizacao: new Date().toISOString(),
            ...(histNovo ? { historicoPagamentos: histNovo } : {}),
          });
        }
      } catch (err) {
        fsError(err, "Vendas:excluirReverteMensalidade");
      }
    }

    await logAction({ tenantUid, nomeUsuario, cargo, acao: LOG_ACAO.EXCLUIR, modulo: LOG_MODULO.VENDAS, descricao: `Excluiu Venda ${vendaId} definitivamente` });
    setExcluindoDef(null);
    setDetalhe(null);
  };

  /* Filtros — ativas */
  const vendasFiltradas = useMemo(() => {
    let lista = filtrarPorPeriodo(vendas.filter(v => v.status !== "cancelada" && v.origem !== "pdv" && v.origem !== "mesa"), period, dataInicio, dataFim);
    if (search.trim()) {
      const q = search.toLowerCase();
      lista = lista.filter(v =>
        v.id?.toLowerCase().includes(q) ||
        v.cliente?.toLowerCase().includes(q) ||
        v.vendedor?.toLowerCase().includes(q)
      );
    }
    // Ordenação por coluna
    lista = [...lista].sort((a, b) => {
      let va, vb;
      if (sortKey === "id") {
        va = parseInt(a.id?.replace(/\D/g, "") || "0", 10);
        vb = parseInt(b.id?.replace(/\D/g, "") || "0", 10);
      } else if (sortKey === "cliente") {
        va = (a.cliente || "").toLowerCase();
        vb = (b.cliente || "").toLowerCase();
      } else if (sortKey === "produto") {
        va = (a.itens?.[0]?.nome || "").toLowerCase();
        vb = (b.itens?.[0]?.nome || "").toLowerCase();
      } else if (sortKey === "data") {
        va = a.data?.toDate ? a.data.toDate() : new Date(a.data || 0);
        vb = b.data?.toDate ? b.data.toDate() : new Date(b.data || 0);
      } else if (sortKey === "total") {
        va = Number(a.total || 0);
        vb = Number(b.total || 0);
      } else {
        va = (a[sortKey] || "").toString().toLowerCase();
        vb = (b[sortKey] || "").toString().toLowerCase();
      }
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      // Desempate por criadoEm (mais recente primeiro)
      const ca = new Date(a.criadoEm || 0);
      const cb = new Date(b.criadoEm || 0);
      return cb - ca;
    });
    return lista;
  }, [vendas, period, dataInicio, dataFim, search, sortKey, sortDir]);

  /* Filtros — canceladas (mesmo período e busca) */
  const vendasCanceladas = useMemo(() => {
    let lista = filtrarPorPeriodo(vendas.filter(v => v.status === "cancelada"), period, dataInicio, dataFim);
    if (search.trim()) {
      const q = search.toLowerCase();
      lista = lista.filter(v =>
        v.id?.toLowerCase().includes(q) ||
        v.cliente?.toLowerCase().includes(q) ||
        v.vendedor?.toLowerCase().includes(q)
      );
    }
    return lista;
  }, [vendas, period, dataInicio, dataFim, search]);

  /* ── PDV: separado ── */
  const vendasPDV = useMemo(() => {
    let lista = filtrarPorPeriodo(
      vendas.filter(v => v.origem === "pdv" && v.status !== "cancelada"),
      period, dataInicio, dataFim
    );
    if (search.trim()) {
      const q = search.toLowerCase();
      lista = lista.filter(v =>
        (v.idVenda || v.id)?.toLowerCase().includes(q) ||
        v.cliente?.toLowerCase().includes(q) ||
        v.vendedorNome?.toLowerCase().includes(q)
      );
    }
    return lista.sort((a, b) => {
      let va, vb;
      if (pdvSortKey === "id") {
        va = parseInt((a.idVenda || a.id)?.replace(/\D/g, "") || "0", 10);
        vb = parseInt((b.idVenda || b.id)?.replace(/\D/g, "") || "0", 10);
      } else {
        va = a.data?.toDate ? a.data.toDate() : new Date(a.data || 0);
        vb = b.data?.toDate ? b.data.toDate() : new Date(b.data || 0);
      }
      if (va < vb) return pdvSortDir === "asc" ? -1 : 1;
      if (va > vb) return pdvSortDir === "asc" ? 1 : -1;
      const ca = new Date(a.criadoEm || 0);
      const cb = new Date(b.criadoEm || 0);
      return cb - ca;
    });
  }, [vendas, period, dataInicio, dataFim, search, pdvSortKey, pdvSortDir]);

  const vendasMesa = useMemo(() => {
    let lista = filtrarPorPeriodo(
      vendas.filter(v => v.origem === "mesa" && v.status !== "cancelada"),
      period, dataInicio, dataFim
    );
    if (search.trim()) {
      const q = search.toLowerCase();
      lista = lista.filter(v =>
        (v.idVenda || v.id)?.toLowerCase().includes(q) ||
        v.cliente?.toLowerCase().includes(q) ||
        v.vendedorNome?.toLowerCase().includes(q)
      );
    }
    return lista.sort((a, b) => (b.criadoEm || "").localeCompare(a.criadoEm || ""));
  }, [vendas, period, dataInicio, dataFim, search]);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      // data e id: padrão desc (mais recente/maior primeiro)
      setSortDir(key === "data" || key === "id" ? "desc" : "asc");
    }
  };

  const handlePdvSort = (key) => {
    if (pdvSortKey === key) {
      setPdvSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setPdvSortKey(key);
      setPdvSortDir("desc");
    }
  };

  const SortIcon = ({ col }) => {
    if (sortKey !== col) return <ChevronsUpDown size={10} style={{ opacity: .4 }} />;
    return sortDir === "asc"
      ? <ChevronUp size={10} style={{ color: "var(--gold)" }} />
      : <ChevronDown size={10} style={{ color: "var(--gold)" }} />;
  };

  const SortPdvIcon = ({ col }) => {
    if (pdvSortKey !== col) return <ChevronsUpDown size={10} style={{ opacity: .4 }} />;
    return pdvSortDir === "asc"
      ? <ChevronUp size={10} style={{ color: "var(--gold)" }} />
      : <ChevronDown size={10} style={{ color: "var(--gold)" }} />;
  };

  return (
    <>
      <style>{CSS}</style>
      <div id="recibo-print-root" />

      {/* Topbar — search compartilhado entre abas */}
      <header className="vd-topbar">
        <div className="vd-topbar-title">
          <h1>{tab === "ativas" ? "Vendas" : tab === "canceladas" ? "Vendas Canceladas" : tab === "mesas" ? "Vendas de Mesas" : "Vendas PDV"}</h1>
          <p>{tab === "ativas" ? "Gerencie e acompanhe todas as vendas" : tab === "canceladas" ? "Histórico de vendas canceladas" : tab === "mesas" ? "Vendas finalizadas pelo módulo de Mesas" : "Vendas realizadas pelo Ponto de Venda"}</p>
        </div>

        <div className="vd-search" data-tour="vd-busca">
          <Search size={13} color="var(--text-3)" />
          <input
            placeholder="Buscar por ID ou cliente..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        {tab === "ativas" && podeCriar && (
          <button data-tour="vd-nova" onClick={() => setModalNova(true)}
            style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 16px", borderRadius: 9, background: "var(--gold)", color: "#0a0808", border: "none", cursor: "pointer", fontFamily: "'DM Sans', sans-serif", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", flexShrink: 0, transition: "opacity .13s" }}
          >
            <Plus size={14} /> <span><u>N</u>ova Venda</span>
          </button>
        )}
      </header>

      {/* ── Tabs ── */}
      <div className="vd-tabs" data-tour="vd-abas">
        <button
          className={`vd-tab ${tab === "ativas" ? "active" : ""}`}
          onClick={() => setTab("ativas")}
        >
          <ShoppingCart size={14} /> Vendas
          <span className="vd-tab-badge">{vendasFiltradas.length}</span>
        </button>
        <button
          className={`vd-tab ${tab === "mesas" ? "active" : ""}`}
          onClick={() => setTab("mesas")}
        >
          <UtensilsCrossed size={14} /> Mesas
          <span className="vd-tab-badge">{vendasMesa.length}</span>
        </button>
        <button
          className={`vd-tab ${tab === "pdv" ? "active" : ""}`}
          onClick={() => setTab("pdv")}
        >
          <Barcode size={14} /> PDV
          <span className="vd-tab-badge">{vendasPDV.length}</span>
        </button>
        <button
          className={`vd-tab cancelada ${tab === "canceladas" ? "active" : ""}`}
          onClick={() => setTab("canceladas")}
        >
          <Ban size={14} /> Canceladas
          <span className="vd-tab-badge">{vendasCanceladas.length}</span>
        </button>
      </div>

      {/* Filtros de período — compartilhado entre abas */}
      <div className="vd-periods" data-tour="vd-periodos">
        {PERIODS.map(p => (
          <button
            key={p}
            className={`vd-period-btn ${period === p ? "active" : ""}`}
            onClick={() => setPeriod(p)}
          >{p}</button>
        ))}
        {period === "Personalizado" && (
          <div className="vd-period-custom">
            <span className="vd-period-sep" />
            <span className="vd-period-custom-label">De</span>
            <input
              type="date"
              className="vd-period-date"
              value={dataInicio}
              max={dataFim || undefined}
              onChange={e => setDataInicio(e.target.value)}
            />
            <span className="vd-period-custom-label">até</span>
            <input
              type="date"
              className="vd-period-date"
              value={dataFim}
              min={dataInicio || undefined}
              onChange={e => setDataFim(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* ── Tabela: Vendas Ativas ── */}
      {tab === "ativas" && (
        <div className="ag-content">
          <div className="vd-table-wrap" data-tour="vd-tabela">
            <div className="vd-table-header">
              <div className="vd-table-title">
                Todas as vendas
                <span className="vd-count-badge">{vendasFiltradas.length}</span>
              </div>
              <div className="vd-table-actions">
                <button className="vd-export-btn" onClick={() => exportarCSV(vendasFiltradas)}>
                  <Download size={11} /> CSV
                </button>
              </div>
            </div>

            <div className="vd-row vd-row-head">
              <span>
                <span className={`vd-th-sort ${sortKey === "id" ? "active" : ""}`} onClick={() => handleSort("id")}>
                  ID <SortIcon col="id" />
                </span>
              </span>
              <span>
                <span className={`vd-th-sort ${sortKey === "cliente" ? "active" : ""}`} onClick={() => handleSort("cliente")}>
                  CLIENTE <SortIcon col="cliente" />
                </span>
              </span>
              <span>
                <span className={`vd-th-sort ${sortKey === "data" ? "active" : ""}`} onClick={() => handleSort("data")}>
                  DATA <SortIcon col="data" />
                </span>
              </span>
              <span>PAGAMENTO</span>
              <span>VENDEDOR</span>
              <span>
                <span className={`vd-th-sort ${sortKey === "produto" ? "active" : ""}`} onClick={() => handleSort("produto")}>
                  ITENS <SortIcon col="produto" />
                </span>
              </span>
              <span>
                <span className={`vd-th-sort ${sortKey === "total" ? "active" : ""}`} onClick={() => handleSort("total")}>
                  TOTAL <SortIcon col="total" />
                </span>
              </span>
              <span style={{ textAlign: "right" }}>AÇÕES</span>
            </div>

            {loading ? (
              <div className="vd-loading">Carregando vendas...</div>
            ) : vendasFiltradas.length === 0 ? (
              <div className="vd-empty">
                <ShoppingCart size={28} color="var(--text-3)" style={{ marginBottom: 8 }} />
                <p>Nenhuma venda encontrada.</p>
              </div>
            ) : vendasFiltradas.map(v => (
              <div key={v.id} className="vd-row" onClick={() => setDetalhe(v)}>
                <span className="vd-vid">{v.idVenda || v.id}</span>
                <span className="vd-cliente">{v.cliente || "—"}</span>
                <span>{fmtData(v.data)}</span>
                <span><span className="vd-fp-badge">{v.formaPagamento || "—"}</span></span>
                <span>{v.vendedor || "—"}{v.vendedorCargo && (
                  <span style={{ fontSize: 10, color: "var(--text-3)", marginLeft: 5 }}>({v.vendedorCargo})</span>
                )}</span>
                <span>{v.itens?.length || 0} item(s)</span>
                <span className="vd-total">{fmtR$(v.total)}</span>
                <div className="vd-actions" onClick={e => e.stopPropagation()}>
                  {podeEditar && (
                    <button className="btn-icon btn-icon-edit" onClick={() => setEditando(v)} title="Editar">
                      <Edit2 size={13} />
                    </button>
                  )}
                  {podeCancelar && (
                    <button className="btn-icon btn-icon-cancel" onClick={() => setDeletando(v)} title="Cancelar venda">
                      <Ban size={13} />
                    </button>
                  )}
                  {podeExcluir && (
                    <button className="btn-icon btn-icon-del" onClick={() => setExcluindoDef(v)} title="Excluir permanentemente">
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Tabela: Vendas de Mesas ── */}
      {tab === "mesas" && (
        <div className="ag-content">
          <div className="vd-table-wrap" data-tour="vd-tabela">
            <div className="vd-table-header">
              <div className="vd-table-title">
                Vendas de Mesas
                <span className="vd-count-badge">{vendasMesa.length}</span>
              </div>
              <div className="vd-table-actions">
                <button className="vd-export-btn" onClick={() => exportarCSV(vendasMesa)}>
                  <Download size={11} /> CSV
                </button>
              </div>
            </div>

            <div className="vd-row vd-row-head">
              <span>MESA</span>
              <span>CLIENTE</span>
              <span>DATA</span>
              <span>PAGAMENTOS</span>
              <span>OPERADOR</span>
              <span>ITENS</span>
              <span>TOTAL</span>
            </div>

            {loading ? (
              <div className="vd-loading">Carregando...</div>
            ) : vendasMesa.length === 0 ? (
              <div className="vd-empty">
                <UtensilsCrossed size={28} color="var(--text-3)" style={{ marginBottom: 8 }} />
                <p>Nenhuma venda de mesa no período.</p>
              </div>
            ) : vendasMesa.map(v => {
              const pagLabel = (v.pagamentos || []).map(p => p.label).join(" + ") || v.formaPagamento || "—";
              return (
                <div key={v.id} className="vd-row" onClick={() => setDetalhe(v)}>
                  <span className="vd-vid">{v.mesaNumero != null ? `Mesa ${v.mesaNumero}` : "—"}</span>
                  <span className="vd-cliente">{v.cliente || "—"}</span>
                  <span>{fmtData(v.data)}</span>
                  <span><span className="vd-fp-badge">{pagLabel}</span></span>
                  <span>{v.vendedorNome || "—"}</span>
                  <span>{v.itens?.length || 0} item(s)</span>
                  <span className="vd-total">{fmtR$(v.total)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Tabela: Vendas Canceladas ── */}
      {tab === "canceladas" && (
        <div className="ag-content">
          <div className="vd-table-wrap" data-tour="vd-tabela">
            <div className="vd-table-header">
              <div className="vd-table-title" style={{ color: "var(--red)" }}>
                Vendas Canceladas
                <span className="vd-count-badge" style={{ background: "rgba(224,82,82,.1)", color: "var(--red)", borderColor: "rgba(224,82,82,.2)" }}>
                  {vendasCanceladas.length}
                </span>
              </div>
              <div className="vd-table-actions">
                <button className="vd-export-btn" onClick={() => exportarCSV(vendasCanceladas)}>
                  <Download size={11} /> CSV
                </button>
              </div>
            </div>

            <div className="vd-row-cancelada vd-row-cancelada-head">
              <span>ID</span>
              <span>CLIENTE</span>
              <span>DATA VENDA</span>
              <span>TOTAL</span>
              <span>CANCELADA POR</span>
              <span>DATA CANCEL.</span>
            </div>

            {loading ? (
              <div className="vd-loading">Carregando...</div>
            ) : vendasCanceladas.length === 0 ? (
              <div className="vd-empty">
                <Ban size={28} color="var(--text-3)" style={{ marginBottom: 8 }} />
                <p>{search.trim() ? "Nenhuma venda cancelada encontrada para essa busca." : "Nenhuma venda cancelada."}</p>
              </div>
            ) : vendasCanceladas.map(v => (
              <div key={v.id} className="vd-row-cancelada" onClick={() => setDetalhe(v)}>
                <span className="vd-vid">{v.idVenda || v.id}</span>
                <span className="vd-cliente">{v.cliente || "—"}</span>
                <span>{fmtData(v.data)}</span>
                <span className="vd-total" style={{ color: "var(--red)", textDecoration: "line-through", opacity: .7 }}>
                  {fmtR$(v.total)}
                </span>
                <span style={{ color: "var(--text-2)" }}>
                  {typeof v.canceladaPor === "string"
                    ? v.canceladaPor
                    : (v.canceladaPor?.nome || "—")}
                  {typeof v.canceladaPor !== "string" && v.canceladaPor?.cargo && (
                    <span style={{ fontSize: 10, color: "var(--text-3)", marginLeft: 5 }}>
                      ({v.canceladaPor.cargo})
                    </span>
                  )}
                </span>
                <span style={{ color: "var(--text-3)" }}>
                  {v.canceladaEm
                    ? fmtData(v.canceladaEm?.toDate ? v.canceladaEm.toDate().toISOString().split("T")[0] : v.canceladaEm)
                    : "—"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Tabela: Vendas PDV ── */}
      {tab === "pdv" && (
        <div className="ag-content">
          <div className="vd-table-wrap" data-tour="vd-tabela">
            <div className="vd-table-header">
              <div className="vd-table-title">
                Vendas PDV
                <span className="vd-count-badge">{vendasPDV.length}</span>
              </div>
              <div className="vd-table-actions">
                <button className="vd-export-btn" onClick={() => exportarCSV(vendasPDV)}>
                  <Download size={11} /> CSV
                </button>
              </div>
            </div>

            <div className="vd-row vd-row-head">
              <span>
                <span className={`vd-th-sort ${pdvSortKey === "id" ? "active" : ""}`} onClick={() => handlePdvSort("id")}>
                  ID <SortPdvIcon col="id" />
                </span>
              </span>
              <span>CLIENTE</span>
              <span>
                <span className={`vd-th-sort ${pdvSortKey === "data" ? "active" : ""}`} onClick={() => handlePdvSort("data")}>
                  DATA <SortPdvIcon col="data" />
                </span>
              </span>
              <span>PAGAMENTOS</span>
              <span>OPERADOR</span>
              <span>ITENS</span>
              <span>TOTAL</span>
              <span style={{ textAlign: "right" }}>AÇÕES</span>
            </div>

            {loading ? (
              <div className="vd-loading">Carregando...</div>
            ) : vendasPDV.length === 0 ? (
              <div className="vd-empty">
                <Barcode size={28} color="var(--text-3)" style={{ marginBottom: 8 }} />
                <p>Nenhuma venda pelo PDV no período.</p>
              </div>
            ) : vendasPDV.map(v => {
              const pagLabel = (v.pagamentos || []).map(p => p.label).join(" + ") || v.formaPagamento || "—";
              return (
                <div key={v.id} className="vd-row" onClick={() => setDetalhe(v)}>
                  <span className="vd-vid">{v.idVenda || v.id}</span>
                  <span className="vd-cliente">{v.cliente || "—"}</span>
                  <span>{fmtData(v.data)}</span>
                  <span><span className="vd-fp-badge">{pagLabel}</span></span>
                  <span>{v.vendedorNome || "—"}</span>
                  <span>{v.itens?.length || 0} item(s)</span>
                  <span className="vd-total">{fmtR$(v.total)}</span>
                  <div className="vd-actions" onClick={e => e.stopPropagation()}>
                    {podeExcluir && (
                      <button className="btn-icon btn-icon-del" onClick={() => setExcluindoDef(v)} title="Excluir permanentemente">
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modais */}
      {modalNova && (
        <ModalNovaVenda
          uid={tenantUid}
          cargo={cargo}
          vendedorId={vendedorId}
          vendedorNome={vendedorNomeEfetivo}
          clientes={clientes}
          produtos={produtos}
          servicos={servicos}
          vendedores={vendedores}
          taxas={taxas}
          empresa={configEmpresa}
          onSave={handleSave}
          onClose={() => setModalNova(false)}
        />
      )}

      {editando && (
        <ModalNovaVenda
          venda={editando}
          uid={tenantUid}
          cargo={cargo}
          vendedorId={vendedorId}
          vendedorNome={vendedorNomeEfetivo}
          clientes={clientes}
          produtos={produtos}
          servicos={servicos}
          vendedores={vendedores}
          taxas={taxas}
          empresa={configEmpresa}
          onSave={handleSave}
          onClose={() => setEditando(null)}
        />
      )}

      {detalhe && (
        <ModalDetalheVenda
          venda={detalhe}
          empresa={configEmpresa}
          onClose={() => setDetalhe(null)}
          onEditar={
            podeEditar && (detalhe?.status !== "cancelada" || cargo === "admin")
              ? (v) => { setDetalhe(null); setEditando(v); }
              : null
          }
          onCancelar={
            podeCancelar && detalhe?.status !== "cancelada"
              ? (v) => { setDetalhe(null); setDeletando(v); }
              : null
          }
          onExcluirDef={podeExcluir ? (v) => { setDetalhe(null); setExcluindoDef(v); } : null}
          isAdmin={cargo === "admin"}
        />
      )}

      {deletando && (
        <ModalCancelarVenda
          venda={deletando}
          onConfirm={handleCancelar}
          onClose={() => setDeletando(null)}
        />
      )}

      {excluindoDef && (
        <ModalExcluirVenda
          venda={excluindoDef}
          onConfirm={handleExcluirDefinitivo}
          onClose={() => setExcluindoDef(null)}
        />
      )}
    </>
  );
}
