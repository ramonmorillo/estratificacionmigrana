import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {evaluate, legacy, current, levelOf} from '../scripts/eval-extractor.js';
import {GOLD, REFERENCE_DATE} from './fixtures/extractor-gold.js';
import {extract, analyzeUncertainty, buildInterview} from '../src/cmo-ds/cmo-clinical-extractor.js';
import {adapter, withCase} from '../src/extractor/adapter.js';
import {VARIABLES, scoreCase} from '../src/core.mjs';

const run = (t, o = {}) => extract(t, adapter, {referenceDate: REFERENCE_DATE, ...o});

test('banco sintético: ≥30 casos, conjuntos dev/eval separados, ids únicos', () => {
  assert.ok(GOLD.length >= 30); assert.equal(new Set(GOLD.map(c => c.id)).size, GOLD.length);
  assert.ok(GOLD.filter(c => c.set === 'dev').length >= 10 && GOLD.filter(c => c.set === 'eval').length >= 15);
});
for (const set of ['dev', 'eval']) test(`evaluación (${set}): sin firmes indebidas, sin errores de valor/puntuación y mejor sensibilidad que el extractor anterior`, () => {
  const cs = GOLD.filter(c => c.set === set), a = evaluate(legacy, cs).t, b = evaluate(current, cs).t;
  assert.equal(b.unsafe, 0); assert.equal(b.wrongValue, 0); assert.equal(b.scoring, 0); assert.equal(b.priorityDiff, 0);
  assert.ok(b.tp >= a.tp && b.fp <= a.fp);
});
test('regresión: el motor original scoreCase da lo mismo para las respuestas de referencia (instantánea)', () => {
  const snap = JSON.parse(fs.readFileSync(new URL('./fixtures/calc-snapshot.json', import.meta.url), 'utf8'));
  for (const c of GOLD) assert.deepEqual(levelOf(Object.entries(c.gold).filter(([, g]) => g !== 'review')), snap[c.id], c.id);
});
test('las propuestas usan solo IDs de opción de core.mjs', () => {
  for (const c of GOLD) for (const v of Object.values(run(c.text).variables)) for (const p of v.proposals) if (p.value != null && typeof p.value !== 'object')
    assert.ok(VARIABLES.find(x => x.id === v.id).options.some(o => o.id === p.value), `${c.id}/${v.id}: ${p.value}`);
});
test('«migraña desde hace 15 años» no es la edad; edad y sexo explícitos', () => {
  assert.equal(run('Migraña desde hace 15 años.').variables.edad.status, 'grey');
  assert.equal(run('Varón de 62 años.').variables.edad.value, 'mayor_60');
  assert.equal(run('Mujer de 60 años.').variables.edad.value, 'hasta_60');
});
test('IMC: solo >30 puntúa; sobrepeso/obesidad sin cifra no son firmes', () => {
  assert.equal(run('IMC 30.').variables.peso_estado_nutricional.value, 'imc_hasta_30');
  assert.equal(run('IMC 30,5.').variables.peso_estado_nutricional.value, 'imc_mayor_30');
  for (const t of ['Paciente con sobrepeso.', 'Paciente con obesidad.']) assert.notEqual(run(t).variables.peso_estado_nutricional.status, 'green', t);
});
test('frecuencia: cortes del modelo; la medicación sintomática no se confunde con días de cefalea', () => {
  assert.equal(run('7 días de migraña al mes.').variables.tipo_frecuencia_migrana.value, 'episodica_baja');
  assert.equal(run('8 días de migraña al mes.').variables.tipo_frecuencia_migrana.value, 'episodica_alta');
  assert.notEqual(run('15 días de cefalea al mes.').variables.tipo_frecuencia_migrana.status, 'green');
  assert.equal(run('Triptanes 12 días al mes.').variables.tipo_frecuencia_migrana.status, 'grey');
  assert.notEqual(run('Migraña episódica.').variables.tipo_frecuencia_migrana.status, 'green');
});
test('HIT-6/MIDAS: solo el grado severo tiene corte en el modelo', () => {
  assert.equal(run('HIT-6 60.').variables.impacto_discapacidad.value, 'severo');
  assert.equal(run('MIDAS 21.').variables.impacto_discapacidad.value, 'severo');
  assert.notEqual(run('HIT-6 59.').variables.impacto_discapacidad.status, 'green');
});
test('negación con enumeración; la negación de un ítem no vale «No» global; familiares no se atribuyen', () => {
  const r = run('No presenta ansiedad ni depresión, aunque sí hipertensión arterial.').variables;
  assert.notEqual(r.comorbilidades_psiquiatricas.status, 'green'); assert.equal(r.comorbilidades_no_psiquiatricas.value, 'cardiovascular');
  assert.notEqual(run('Madre con depresión.').variables.comorbilidades_psiquiatricas.status, 'green');
});
test('comorbilidad no psiquiátrica: cardiovascular prevalece; dolor crónico solo es un mínimo', () => {
  assert.equal(run('Dolor crónico e hipertensión arterial.').variables.comorbilidades_no_psiquiatricas.value, 'cardiovascular');
  assert.notEqual(run('Dolor crónico.').variables.comorbilidades_no_psiquiatricas.status, 'green');
});
test('la ausencia de información nunca es un valor seguro (ni siquiera sexo «otro»)', () => {
  const r = run('Paciente en seguimiento.').variables; for (const v of Object.values(r)) assert.equal(v.status, 'grey', v.id);
});
test('vía de administración desde fármacos: anti-CGRP específico; oral en revisión; fármaco fracasado no cuenta', () => {
  assert.equal(run('Tratamiento con erenumab 70 mg subcutáneo mensual.').variables.via_administracion.value, 'subcutanea');
  assert.notEqual(run('Tratamiento con topiramato 100 mg.').variables.via_administracion.status, 'green');
  assert.equal(run('Fracaso a topiramato por ineficacia.').variables.via_administracion.status, 'grey');
});
test('fracasos: recuento explícito; por fármacos solo mínimo en revisión', () => {
  assert.equal(run('Dos fracasos terapéuticos previos.').variables.fracasos_anti_cgrp.value, 'dos');
  assert.notEqual(run('Fracaso a topiramato y propranolol por ineficacia.').variables.fracasos_anti_cgrp.status, 'green');
});
test('umbrales externos (sintomática, cafeína) nunca producen valor firme; variables manuales no son verdes', () => {
  for (const t of ['Triptanes 12 días al mes.', 'Toma 6 cafés al día.']) for (const v of Object.values(run(t).variables)) assert.notEqual(v.status === 'green', true, `${t}/${v.id}`);
  const r = run('Pluripatológico. Vulnerabilidad social. Dificultad para comprender las instrucciones. Interacciones.');
  for (const v of Object.values(r.variables)) if (v.resolution === 'manual') { assert.notEqual(v.status, 'green', v.id); assert.equal(v.batchConfirmable, false, v.id); }
});
test('determinismo', () => { const t = 'Mujer de 52 años con migraña crónica. IMC 33. HIT-6 65.'; assert.deepEqual(run(t).variables, run(t).variables); });
test('entrevista local y análisis de incertidumbre con el motor original', () => {
  const res = run('Mujer de 40 años. IMC 28.'); assert.ok(buildInterview(res, adapter).items.length > 0);
  const confirmed = Object.fromEntries(Object.values(res.variables).filter(v => v.status === 'green').map(v => [v.id, v.value]));
  const u = analyzeUncertainty(withCase(a => scoreCase(a)), confirmed);
  assert.equal(typeof u.reliable, 'boolean'); if (!u.reliable) assert.ok(u.reason);
});
test('privacidad: sin red, almacenamiento persistente, consola ni reloj en el adaptador', () => {
  const src = fs.readFileSync(new URL('../src/extractor/adapter.js', import.meta.url), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|console\.|new Date\(|Date\.now/.test(src));
});
test('el motor y el extractor anterior siguen fijados por hash', () => {
  const frozen = JSON.parse(fs.readFileSync(new URL('./fixtures/clinical.sha256.json', import.meta.url), 'utf8'));
  for (const [file, hash] of Object.entries(frozen)) { const f = new URL(`../src/${file}`, import.meta.url); if (fs.existsSync(f)) assert.equal(crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), hash, file); }
});
