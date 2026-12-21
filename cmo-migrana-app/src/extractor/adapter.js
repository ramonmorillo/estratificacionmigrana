// Adaptador CMO-Migraña para el CMO Clinical Extractor (núcleo común, DS 0.4.0).
// Propone IDs de opción de core.mjs (p. ej. 'mayor_60', 'cronica'). No asigna puntos: el único motor es scoreCase()
// (core.mjs, sin cambios). La ausencia de información NUNCA se propone como «No»/valor seguro, ni siquiera donde el modelo
// define que «no consta» equivale a la opción de 0 puntos (p. ej. sexo «otro»): eso lo decide el profesional.
// Solo se aplican los cortes que el MODELO define (edad 60, IMC 30, frecuencia <8 / 8-14 / ≥15, HIT-6 ≥60 / MIDAS ≥21,
// ≥3 fracasos). Donde el modelo dice «según documento» sin cifras (cafeína, uso excesivo de sintomática, interacciones,
// alto riesgo, nivel socioeconómico, formación, pluripatología, cambio «relevante») se muestra evidencia y, como mucho, una
// propuesta en revisión marcada [PENDIENTE]; nunca un valor firme derivado de un umbral externo.
// Alcance de idioma: español (el léxico del núcleo es español).
import {VARIABLES} from '../core.mjs';
import {evidenceOf, contextOf as coreContextOf} from '../cmo-ds/cmo-extractor-core.js';

export const ADAPTER_VERSION = '1.0.0';
const NUM_WORDS = {un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, ningun: 0, ninguno: 0, ninguna: 0, cero: 0};
const NUM = '(\\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|cero|ningun|ninguno|ninguna)';
const toNumber = s => { if (s == null) return null; const k = String(s).trim(); if (k in NUM_WORDS) return NUM_WORDS[k]; const n = Number(k.replace(',', '.')); return Number.isFinite(n) ? n : null; };
const sentenceText = (doc, i) => { const s = doc.sentenceAt(i); return doc.t.slice(s.start, s.end); };
const fn = f => (m, doc, opts) => f(m, doc, opts, sentenceText(doc, m.index));
const rev = (reason, value = null) => ({review: true, value, reason});
const ok = (value, reason) => ({value, reason});
const PENDIENTE_DOC = '[PENDIENTE: el modelo dice «según documento» y el documento fuente no está en el repositorio]';

// Edad actual. «migraña desde hace 15 años» no es una edad.
const AGE_RE = /(?:\bedad\s*(?:de|:|=)?\s*(\d{1,3})\b|\b(?:varon|mujer|hombre|paciente|senor|senora|adulto|adulta|nino|nina|adolescente)\s*,?\s*(?:de\s+)?(\d{1,3})\s*(?:anos|a)\b(?!\s*(?:de|desde|tras|despues))|\b(\d{1,3})\s*anos\s+de\s+edad\b|\b(\d{1,3})\s*(?:anos|a)\s*,?\s*(?:varon|mujer|hombre)\b|\bde\s+(\d{1,3})\s+anos\b(?!\s*(?:de|desde|tras|despues)))/;
const ageOf = m => toNumber(m.slice(1).find(Boolean));

const PREV_DRUGS = 'topiramato|propranolol|amitriptilina|nortriptilina|flunarizina|candesartan|valproato|acido valproico|venlafaxina|onabotulinumtoxina|toxina botulinica|botox|erenumab|galcanezumab|fremanezumab|eptinezumab|atogepant|rimegepant|lisinopril|metoprolol|atenolol|nadolol|gabapentina|pregabalina|zonisamida';
const STRONG_SYMPTOMATIC = 'triptanes?|sumatriptan|rizatriptan|zolmitriptan|eletriptan|naratriptan|almotriptan|frovatriptan|opioides?|tramadol|codeina|ergotamina|analgesicos? combinados?';
const SIMPLE_SYMPTOMATIC = 'paracetamol|ibuprofeno|aines|antiinflamatorios?|aspirina|acido acetilsalicilico|naproxeno|diclofenaco|metamizol|analgesicos?';

const RULES = {
  situacion_reproductiva: [
    {id: 'situacion_reproductiva.1', ignoreNegation: true, description: 'Prueba de embarazo negativa', re: /\b(?:test|prueba) de embarazo negativ[oa]\b/, value: 'no_aplica'},
    {id: 'situacion_reproductiva.2', description: 'Embarazo o lactancia', re: /\b(?:embarazada|gestante|embarazo|lactancia|lactante|amamantando|amamanta|puerperio|posparto|postparto)\b/, whenNegated: 'no_aplica', value: 'si', exclude: /\bdeseo gestacional\b/},
    {id: 'situacion_reproductiva.3', description: 'Deseo gestacional (el criterio exige «inminente»)', re: /\b(?:deseo gestacional|planifica(?:ndo)? (?:un )?embarazo|busqueda de embarazo|desea (?:quedarse embarazada|embarazo|gestacion))\b/, whenNegated: 'no_aplica',
      value: fn((m, doc, o, s) => /(inminente|proximo ano|proximos (?:12|doce|meses)|a corto plazo|este ano|en breve)/.test(s) ? ok('si', 'Deseo gestacional inminente') : rev('Deseo gestacional sin plazo: el modelo exige «inminente»', 'si'))}],
  edad: [
    {id: 'edad.1', re: AGE_RE, ignoreNegation: true, description: 'Edad explícita', value: m => { const n = ageOf(m); if (n === null || n > 120) return rev('Edad fuera de rango plausible'); return ok(n < 18 ? 'menor_18' : n > 60 ? 'mayor_60' : 'hasta_60', `Edad ${n} años`); }}],
  sexo: [
    {id: 'sexo.1', description: 'Sexo femenino', re: /\b(?:mujer|sexo femenino|paciente femenina|femenina)\b/, value: 'femenino', whenNegated: 'review'},
    {id: 'sexo.2', description: 'Sexo masculino', re: /\b(?:varon|hombre|sexo masculino|paciente masculino|masculino)\b/, value: 'otro', whenNegated: 'review'}],
  peso_estado_nutricional: [
    {id: 'peso_estado_nutricional.1', ignoreNegation: true, description: 'IMC numérico', re: /\b(?:imc|indice de masa corporal)\b\s*(?:de|=|:|es|actual)?\s*(\d{2}(?:[.,]\d{1,2})?)\b/,
      value: m => { const n = Number(m[1].replace(',', '.')); if (!Number.isFinite(n) || n < 10 || n > 80) return rev('IMC fuera de rango plausible'); return ok(n > 30 ? 'imc_mayor_30' : 'imc_hasta_30', `IMC ${m[1]} (corte del modelo: >30)`); }},
    {id: 'peso_estado_nutricional.2', whenNegated: 'review', description: 'Obesidad sin cifra: puede ser IMC = 30', re: /\bobesidad\b/, value: rev('Obesidad sin IMC: el corte del modelo es >30 (IMC = 30 no puntúa); confirmar el IMC', 'imc_mayor_30')},
    {id: 'peso_estado_nutricional.3', whenNegated: 'review', description: 'Sobrepeso o bajo peso: no supera 30', re: /\b(?:sobrepeso|bajo peso|normopeso|peso normal|desnutricion)\b/, value: rev('Sobrepeso/normopeso/bajo peso sugiere IMC ≤30; confirmar con la cifra', 'imc_hasta_30')}],
  tipo_frecuencia_migrana: [
    {id: 'tipo_frecuencia_migrana.1', description: 'Migraña crónica (diagnóstico explícito)', whenNegated: 'review', re: /\b(?:migrana cronica|cefalea cronica)\b/, value: 'cronica'},
    {id: 'tipo_frecuencia_migrana.2', description: 'Migraña episódica de alta/baja frecuencia (etiqueta del modelo)', whenNegated: 'review', re: /\bmigrana episodica de (alta|baja) frecuencia\b/, value: m => ok(m[1] === 'alta' ? 'episodica_alta' : 'episodica_baja', `Episódica de ${m[1]} frecuencia`)},
    {id: 'tipo_frecuencia_migrana.3', ignoreNegation: true, description: 'Episódica sin frecuencia: no permite elegir categoría', re: /\b(?:migrana|cefalea) episodica\b(?! de (?:alta|baja) frecuencia)/, reviewOnly: true},
    {id: 'tipo_frecuencia_migrana.4', ignoreNegation: true, description: 'Días por mes', re: new RegExp('\\b' + NUM + '(?:\\s*(?:-|–|a|o)\\s*' + NUM + ')?\\s*dias?\\s*(?:de\\s+(migrana|cefalea|dolor de cabeza|crisis)\\s*)?(?:al|por|/|cada)\\s*mes\\b'),
      value: fn((m, doc, o, s) => {
        if (!m[3] && new RegExp('\\b(?:' + STRONG_SYMPTOMATIC + '|' + SIMPLE_SYMPTOMATIC + ')\\b').test(s)) return undefined; // días de medicación sintomática, no de cefalea
        const lo = toNumber(m[1]), hi = m[2] != null ? toNumber(m[2]) : lo; if (lo === null || hi === null || hi > 31) return rev('Cifra fuera de rango');
        const cat = n => n >= 15 ? 'cronica' : n >= 8 ? 'episodica_alta' : 'episodica_baja';
        if (cat(lo) !== cat(hi)) return rev(`Intervalo ${lo}-${hi} días/mes que abarca varias categorías del modelo`, cat(hi));
        if (cat(hi) !== 'cronica') return ok(cat(hi), `${hi} días/mes: ${cat(hi) === 'episodica_alta' ? '8-14' : '<8'} días (categoría del modelo)`);
        const dur = s.match(new RegExp('(?:durante|desde hace|hace|mas de|al menos)\\s+(?:mas de\\s+)?' + NUM + '\\s*(meses|mes|anos|ano)'));
        const months = dur ? toNumber(dur[1]) * (/ano/.test(dur[2]) ? 12 : 1) : null;
        const migraineDays = m[3] === 'migrana' || (!m[3] && /\bmigrana\b/.test(s) && !/\bcefalea|dolor de cabeza\b/.test(s));
        const strictOver3 = months !== null && (months > 3 || (months === 3 && /mas de/.test(s)));
        if (strictOver3 && migraineDays) return ok('cronica', `≥15 días/mes de migraña durante más de 3 meses (criterio del modelo)`);
        return rev(`≥15 días/mes: el modelo exige además >3 meses y ≥8 días con características de migraña (${strictOver3 ? 'duración documentada' : 'duración no documentada'}; ${migraineDays ? 'días de migraña' : 'no se distingue días de cefalea y de migraña'})`, 'cronica');
      })}],
  impacto_discapacidad: [
    {id: 'impacto_discapacidad.1', description: 'Impacto con la etiqueta del modelo', whenNegated: 'review', re: /\b(?:impacto (severo|sustancial|moderado)|(?:poco|ningun) impacto|sin impacto)\b/,
      value: m => ok(m[1] === 'severo' ? 'severo' : m[1] === 'sustancial' ? 'sustancial' : m[1] === 'moderado' ? 'moderado' : 'poco_ninguno', `«${m[0]}»`)}],
  comorbilidades_psiquiatricas: [
    {id: 'comorbilidades_psiquiatricas.1', description: 'Comorbilidad psiquiátrica', whenNegated: 'review', re: /\b(?:ansiedad|trastorno (?:de )?ansiedad|ansioso|depresion|sindrome depresivo|trastorno depresivo|episodio depresivo|depresivo|depresiva|trastorno bipolar|bipolaridad|esquizofrenia|trastorno (?:de )?panico|toc|trastorno obsesivo|tept|estres postraumatico|trastorno psiquiatrico)\b/, value: 'si'},
    {id: 'comorbilidades_psiquiatricas.2', ignoreNegation: true, description: 'Niega patología psiquiátrica en su conjunto', re: /\b(?:sin (?:antecedentes|patologia|comorbilidad(?:es)?|trastornos?) psiquiatric\w+|niega (?:patologia|antecedentes|comorbilidad(?:es)?) psiquiatric\w+|no (?:refiere|presenta|tiene) (?:patologia|antecedentes|comorbilidad(?:es)?) psiquiatric\w+)\b/, value: 'no'},
    {id: 'comorbilidades_psiquiatricas.3', ignoreNegation: true, description: 'Mención genérica psiquiátrica o psicofármacos', re: /\b(?:antecedentes psiquiatricos|seguimiento (?:por )?psiquiatria|psiquiatria)\b/, reviewOnly: true}],
  comorbilidades_no_psiquiatricas: [
    {id: 'comorbilidades_no_psiquiatricas.1', ignoreNegation: true, description: 'Niega comorbilidades no psiquiátricas en su conjunto', re: /\b(?:sin (?:otras )?comorbilidades(?: no psiquiatricas)?|sin otros antecedentes(?: medicos)? de interes|niega otras comorbilidades|no refiere otras comorbilidades)\b/, value: rev('«Sin otras comorbilidades»: no queda claro si incluye hipertensión, dolor crónico o ictus; confirmar', 'no')}],
  pluripatologia: [
    {id: 'pluripatologia.1', description: 'Pluripatología (criterio operativo no definido en el modelo)', whenNegated: 'no', re: /\bpluripatolog\w+\b/, value: rev('Pluripatología mencionada: el modelo no define el criterio operativo ' + PENDIENTE_DOC, 'si')}],
  paciente_naive: [
    {id: 'paciente_naive.1', description: 'Primera visita en Farmacia Hospitalaria (explícita)', whenNegated: 'no', re: /\b(?:primera (?:visita|consulta)(?: (?:en|a|con))?(?: (?:el )?(?:servicio de )?(?:farmacia|consultas? externas?))?|primer contacto con (?:el servicio de )?farmacia)\b/, value: 'si'},
    {id: 'paciente_naive.2', description: 'Seguimiento previo en Farmacia', whenNegated: 'review', re: /\b(?:visita(?: de)? (?:sucesiva|de seguimiento|de revision)|ya (?:ha )?(?:acudido|acude|es atendid[oa])|en seguimiento (?:por|en|con) (?:el servicio de )?farmacia|revision en farmacia)\b/, value: rev('Seguimiento previo en Farmacia sugerido: confirmar que no es la primera visita', 'no')},
    {id: 'paciente_naive.3', ignoreNegation: true, description: '«Naïve» sin especificar a qué: no equivale a primera visita', re: /\bnaive\b/, reviewOnly: true}],
  via_administracion: [
    {id: 'via_administracion.1', ignoreNegation: true, description: 'Sin tratamiento preventivo', re: /\b(?:sin (?:ningun )?tratamiento preventivo|no (?:recibe|toma|realiza|lleva|tiene) (?:ningun )?(?:tratamiento )?preventivo|sin preventivo)\b/, value: 'sin_preventivo'}],
  riesgo_interacciones: [
    {id: 'riesgo_interacciones.1', description: 'Interacciones mencionadas (criterio de «riesgo relevante» no definido)', whenNegated: 'review', re: /\binteraccion(?:es)?\b/, value: rev('Interacción mencionada: el modelo puntúa «riesgo relevante» sin definirlo; la valoración requiere revisión farmacéutica', 'si')}],
  fracasos_anti_cgrp: [
    {id: 'fracasos_anti_cgrp.1', ignoreNegation: true, description: 'Sin fracasos terapéuticos', re: /\b(?:sin fracasos?(?: terapeuticos?)?(?: previos?)?|ningun fracaso(?: terapeutico)?|no (?:ha )?(?:presentado|tenido) fracasos?(?: terapeuticos?)?)\b/, value: 'ninguno'},
    {id: 'fracasos_anti_cgrp.2', ignoreNegation: true, description: 'Número explícito de fracasos', re: new RegExp('\\b' + NUM + '\\s+fracasos?(?:\\s+(?:terapeuticos?|previos?|a preventivos?))*\\b|\\b(?:fracasos?|fallos?)\\s+(?:a|de|con|ante)\\s+' + NUM + '\\s+(?:preventivos?|tratamientos?|farmacos|lineas)\\b'),
      value: m => { const n = toNumber(m[1] ?? m[2]); if (n === null) return rev('Número de fracasos no interpretable'); return ok(n === 0 ? 'ninguno' : n === 1 ? 'uno' : n === 2 ? 'dos' : 'tres_o_mas', `${n} fracaso(s) terapéutico(s) declarados (el modelo no precisa si se refiere solo a anti-CGRP o a cualquier preventivo ${'[PENDIENTE]'})`); }}],
  uso_excesivo_sintomatica: [
    {id: 'uso_excesivo_sintomatica.1', description: 'Uso excesivo declarado', whenNegated: 'no', re: /\b(?:uso excesivo de (?:la )?(?:medicacion|farmacos|analgesicos|tratamiento) sintomatic\w+|uso excesivo de analgesicos|sobreuso de (?:analgesicos|medicacion sintomatica|triptanes?)|abuso de (?:analgesicos|medicacion sintomatica|triptanes?)|cefalea por (?:abuso|uso excesivo|sobreuso) de medicacion)\b/, value: 'si'},
    {id: 'uso_excesivo_sintomatica.2', ignoreNegation: true, description: 'Uso adecuado de medicación de rescate', re: /\buso (?:adecuado|correcto|racional) de (?:la )?medicacion (?:de rescate|sintomatica)\b/, value: 'no'},
    {id: 'uso_excesivo_sintomatica.3', ignoreNegation: true, description: 'Días de sintomática al mes (criterio orientativo)', re: new RegExp('\\b(' + STRONG_SYMPTOMATIC + '|' + SIMPLE_SYMPTOMATIC + ')\\b[^.;]{0,60}?\\b' + NUM + '\\s*dias?\\s*(?:al|por|/)\\s*mes\\b|\\b' + NUM + '\\s*dias?\\s*(?:al|por|/)\\s*mes\\b[^.;]{0,40}?\\b(?:de|con)\\s+(' + STRONG_SYMPTOMATIC + '|' + SIMPLE_SYMPTOMATIC + ')\\b'),
      value: m => { const drug = m[1] || m[4], n = toNumber(m[2] ?? m[3]); if (n === null || n > 31) return rev('Cifra no interpretable'); const strong = new RegExp('^(?:' + STRONG_SYMPTOMATIC + ')$').test(drug); const th = strong ? 10 : 15;
        return rev(`${n} días/mes de «${drug}»: el modelo puntúa «cumple criterios» sin definirlos ${PENDIENTE_DOC}. Referencia orientativa del extractor anterior (ICHD-3): ≥${th} días/mes durante >3 meses; la duración no se evalúa aquí`, n >= th ? 'si' : 'no'); }}],
  cambios_tratamiento: [
    {id: 'cambios_tratamiento.1', ignoreNegation: true, description: 'Sin cambios en el tratamiento', re: /\bsin cambios (?:en |de |del )?(?:el |la )?(?:tratamiento|medicacion|terapia|preventivo)\b(?![^.;]{0,50}\b(?:salvo|excepto|aunque|pero)\b)/, value: 'no'},
    {id: 'cambios_tratamiento.2', description: 'Cambio de tratamiento (cambio «relevante» no definido)', whenNegated: 'no', re: /\b(?:cambio (?:de|en el|del) (?:tratamiento|preventivo|farmaco)|se (?:cambia|modifica|sustituye|suspende|ajusta) (?:el )?(?:tratamiento|preventivo|la dosis)|aumento de dosis|se inicia (?:tratamiento )?(?:preventivo|con))\b/, value: rev('Cambio de tratamiento mencionado: el modelo puntúa un «cambio relevante» sin definir criterio ni periodo ' + PENDIENTE_DOC, 'si')}],
  efectos_adversos: [
    {id: 'efectos_adversos.1', whenNegated: 'review', description: 'Efectos adversos graves', re: /\b(?:efectos? adversos? graves?|reaccion adversa grave|toxicidad grave|reaccion(?:es)? adversas? graves?)\b/, value: 'graves'},
    {id: 'efectos_adversos.2', whenNegated: 'review', description: 'Efectos adversos leves', re: /\befectos? adversos? leves?\b/, value: 'leves'},
    {id: 'efectos_adversos.3', ignoreNegation: true, description: 'Sin efectos adversos', re: /\b(?:sin efectos? adversos?(?! (?:graves?|leves?|moderados?))|ningun efecto adverso|no (?:refiere|presenta) efectos? adversos?(?! (?:graves?|leves?|moderados?))|buena tolerancia|bien tolerad[oa])\b/, value: 'sin_relevantes'},
    {id: 'efectos_adversos.4', ignoreNegation: true, description: 'Sin efectos graves: no descarta leves', re: /\b(?:sin|no (?:refiere|presenta)) efectos? adversos? graves?\b/, value: rev('Sin efectos graves: no descarta efectos leves, que el modelo puntúa', 'sin_relevantes')},
    {id: 'efectos_adversos.5', ignoreNegation: true, description: 'Efectos adversos sin intensidad o moderados', re: /\b(?:efectos? adversos?(?! (?:graves?|leves?))|mal tolerad[oa]|intolerancia|efectos? adversos? moderados?)\b(?<!sin efectos? adversos?)/, reviewOnly: true}],
  falta_adherencia: [
    {id: 'falta_adherencia.1', description: 'Adherencia deficiente', whenNegated: 'no', re: /\b(?:(?:mala|baja|escasa|irregular|deficiente|suboptima|pobre) adherencia|adherencia (?:suboptima|insuficiente|baja|mala|deficiente)|no adherente|falta de adherencia|incumplimiento(?: terapeutico)?|abandono(?: del| de su)? (?:tratamiento|preventivo)|no toma la medicacion segun lo pautado)\b/, value: 'si'},
    {id: 'falta_adherencia.2', ignoreNegation: true, description: 'Olvidos ocasionales: no confirma falta de adherencia', re: /\b(?:olvida(?:s)? (?:alguna )?(?:dosis|toma)|olvidos? ocasional(?:es)?|olvida ocasionalmente)\b/, reviewOnly: true},
    {id: 'falta_adherencia.3', description: 'Buena adherencia documentada', whenNegated: 'review', re: /\b(?:(?:buena|correcta|adecuada|optima) adherencia|adherencia (?:buena|correcta|adecuada|optima)|adherente)\b/, value: 'no'}],
  medicamentos_alto_riesgo: [
    {id: 'medicamentos_alto_riesgo.1', description: 'Mención de alto riesgo (ISMP)', whenNegated: 'review', re: /\b(?:medicamentos? de alto riesgo|lista ismp|alto riesgo ismp|ismp)\b/, value: rev('Mención de alto riesgo/ISMP sin fármaco concreto: verificar el medicamento ' + '[PENDIENTE: lista ISMP-España no incorporada]', 'si')}],
  consumo_cafeina: [
    {id: 'consumo_cafeina.1', ignoreNegation: true, description: 'Sin consumo de cafeína', re: /\b(?:no (?:toma|consume|bebe) (?:cafe|cafeina)|sin consumo de (?:cafe|cafeina)|no consumo de (?:cafe|cafeina)|abstemio de cafeina)\b/, value: 'adecuado'},
    {id: 'consumo_cafeina.2', description: 'Consumo elevado declarado', whenNegated: 'adecuado', re: /\b(?:consumo (?:elevado|excesivo|alto|problematico|abusivo) de (?:cafe|cafeina|bebidas energeticas)|abuso de (?:cafe|cafeina)|cafeina en exceso|bebe mucho cafe|toma mucho cafe)\b/, value: 'alto'},
    {id: 'consumo_cafeina.3', description: 'Consumo moderado declarado', whenNegated: 'review', re: /\bconsumo (?:moderado|ocasional|bajo|esporadico) de (?:cafe|cafeina)\b/, value: rev('Consumo descrito como moderado/ocasional: el modelo no define «problemático»; confirmar', 'adecuado')},
    {id: 'consumo_cafeina.4', ignoreNegation: true, description: 'Consumo cuantificado (criterio orientativo)', re: new RegExp('\\b' + NUM + '\\s+(?:cafes?|tazas(?: de cafe)?|bebidas? (?:de cola|energeticas?)|colas?|latas? de (?:cola|bebida energetica))\\s*(?:al dia|diari\\w+|/dia)\\b'),
      value: m => { const n = toNumber(m[1]); if (n === null) return rev('Cifra no interpretable'); return rev(`${n} consumiciones/día: el modelo no define «elevado/problemático» ${PENDIENTE_DOC}. Referencia orientativa del extractor anterior: >4 consumiciones/día`, n > 4 ? 'alto' : 'adecuado'); }}],
  habitos_sueno: [
    {id: 'habitos_sueno.1', whenNegated: 'adecuados', description: 'Sueño alterado', re: /\b(?:insomnio|duerme mal|sueno fragmentado|mala calidad del sueno|mal descanso|alteracion(?:es)? del sueno|trastorno del sueno|despertares frecuentes)\b/, value: 'alterados'},
    {id: 'habitos_sueno.2', whenNegated: 'review', description: 'Sueño adecuado', re: /\b(?:duerme bien|buen descanso|sueno reparador|sueno adecuado|habitos de sueno adecuados)\b/, value: 'adecuados'},
    {id: 'habitos_sueno.3', ignoreNegation: true, description: 'Apnea del sueño: diagnóstico, no hábito', re: /\bapnea (?:obstructiva )?del sueno\b/, reviewOnly: true}],
  nivel_socioeconomico: [
    {id: 'nivel_socioeconomico.1', description: 'Situación socioeconómica desfavorable', whenNegated: 'review', re: /\b(?:situacion socioeconomica (?:desfavorable|precaria|dificil)|vulnerabilidad social|dificultades economicas|sin recursos|exclusion social|precariedad|desemplead[oa]|sinhogarismo|sin hogar)\b/, value: 'desfavorable'},
    {id: 'nivel_socioeconomico.2', description: 'Sin dificultades socioeconómicas', whenNegated: 'review', re: /\b(?:sin dificultades socioeconomicas|situacion socioeconomica favorable|sin problemas economicos)\b/, value: 'favorable', ignoreNegation: true}],
  formacion_paciente: [
    {id: 'formacion_paciente.1', description: 'Dificultad para asimilar pautas', whenNegated: 'review', re: /\b(?:dificultad(?:es)? (?:para|en) (?:comprender|asimilar|el manejo de)(?: (?:las )?(?:instrucciones|pautas|la pauta))?|bajo nivel de comprension|no comprende las instrucciones|analfabetismo funcional|barrera idiomatica)\b/, value: 'dificultad'},
    {id: 'formacion_paciente.2', description: 'Buena comprensión', whenNegated: 'review', re: /\b(?:buena comprension|comprende (?:adecuadamente|bien) (?:la|las) (?:pauta|pautas|instrucciones)|sin dificultades de comprension)\b/, value: 'sin_dificultad', ignoreNegation: false}]
};

const MANUAL = new Set(['pluripatologia', 'riesgo_interacciones', 'medicamentos_alto_riesgo', 'nivel_socioeconomico', 'formacion_paciente']);
const DERIVABLE = new Set(['peso_estado_nutricional', 'impacto_discapacidad', 'comorbilidades_no_psiquiatricas', 'paciente_naive', 'via_administracion', 'fracasos_anti_cgrp', 'uso_excesivo_sintomatica', 'cambios_tratamiento', 'consumo_cafeina', 'situacion_reproductiva']);
const IV = {
  situacion_reproductiva: ['clinical', '¿Está embarazada, en lactancia o desea gestación inminente?', 'Criterio automático de prioridad 1.'],
  edad: ['other', 'Confirme la edad actual.', 'Cortes del modelo: <18 (modelo pediátrico), ≤60, >60.'],
  sexo: ['other', 'Confirme el sexo registrado.', 'El modelo puntúa solo el sexo femenino; la ausencia de dato no se interpreta como «otro».'],
  peso_estado_nutricional: ['clinical', 'Indique peso y talla o IMC.', 'Corte del modelo: IMC >30.'],
  tipo_frecuencia_migrana: ['clinical', '¿Cuántos días al mes tiene cefalea y cuántos con características de migraña? ¿Desde hace cuánto?', 'Cortes del modelo: <8, 8-14 y ≥15 días/mes (crónica: >3 meses y ≥8 días de migraña).'],
  impacto_discapacidad: ['function', 'Puntuación HIT-6 y/o MIDAS actual.', 'El modelo fija solo el grado severo (HIT-6 ≥60 y/o MIDAS ≥21); los demás grados quedan a criterio profesional [PENDIENTE: cortes].'],
  comorbilidades_psiquiatricas: ['mentalHealth', '¿Tiene ansiedad, depresión u otro trastorno psiquiátrico?', 'El modelo no enumera las comorbilidades psiquiátricas [PENDIENTE].'],
  comorbilidades_no_psiquiatricas: ['clinical', '¿Tiene hipertensión, infarto de miocardio, ictus o dolor crónico?', 'Categorías excluyentes; cardiovascular prevalece sobre dolor crónico.'],
  pluripatologia: ['clinical', '¿Cumple criterios de paciente pluripatológico?', 'Sin criterio operativo en el modelo [PENDIENTE].'],
  paciente_naive: ['other', '¿Es su primera visita en Farmacia Hospitalaria?', 'Variable informativa: no puntúa.'],
  via_administracion: ['clinical', '¿Qué tratamiento preventivo recibe y por qué vía (oral, intravenosa, subcutánea)?', 'Categorías excluyentes; puntúa la categoría, no el número de fármacos.'],
  riesgo_interacciones: ['clinical', 'Revise las interacciones relevantes del tratamiento.', 'Sin criterio operativo en el modelo [PENDIENTE].'],
  fracasos_anti_cgrp: ['clinical', '¿Cuántos fracasos terapéuticos previos ha tenido?', 'El modelo no precisa si cuenta solo anti-CGRP o cualquier preventivo [PENDIENTE].'],
  uso_excesivo_sintomatica: ['clinical', '¿Cuántos días al mes usa medicación sintomática y de qué tipo?', '«Cumple criterios» sin definir en el modelo [PENDIENTE].'],
  cambios_tratamiento: ['clinical', '¿Ha habido un cambio relevante del tratamiento? ¿Cuándo?', '«Cambio relevante» sin definir [PENDIENTE].'],
  efectos_adversos: ['clinical', '¿Tiene efectos adversos? ¿Leves o graves?', 'Opciones del modelo: sin relevantes, leves, graves.'],
  falta_adherencia: ['adherence', 'Valore la adherencia con el método de su servicio [PENDIENTE: el modelo no nombra instrumento].', 'Sospecha de falta de adherencia.'],
  medicamentos_alto_riesgo: ['clinical', 'Revise si algún medicamento figura en la lista ISMP-España de alto riesgo [PENDIENTE: lista no incorporada].', 'Lista ISMP-España vigente.'],
  consumo_cafeina: ['lifestyle', '¿Cuánta cafeína consume al día?', '«Elevado/problemático» sin cifra en el modelo [PENDIENTE].'],
  habitos_sueno: ['lifestyle', '¿Cómo duerme habitualmente?', 'Hábitos del sueño alterados.'],
  nivel_socioeconomico: ['socialSupport', '¿Tiene dificultades socioeconómicas?', 'Juicio profesional/trabajo social.'],
  formacion_paciente: ['healthLiteracy', '¿Tiene dificultades para asimilar las pautas farmacológicas?', 'Sin instrumento nombrado en el modelo [PENDIENTE].']
};

export const variables = VARIABLES.map(v => ({
  id: v.id, label: v.label, dimension: v.dimension, kind: 'select',
  resolution: MANUAL.has(v.id) ? 'manual' : DERIVABLE.has(v.id) ? 'derivable' : 'extractable',
  interview: {category: IV[v.id][0], question: IV[v.id][1], why: IV[v.id][2]}, rules: RULES[v.id] || []
}));

// ---- Impacto: HIT-6 y/o MIDAS (solo el grado severo tiene corte en el modelo) --------------------------------------------
function impactProposals(doc, api) {
  const hit = [...doc.t.matchAll(/\bhit-?6\b[^.;\d]{0,12}(\d{2,3})\b/g)], midas = [...doc.t.matchAll(/\bmidas\b[^.;\d]{0,12}(\d{1,3})\b/g)];
  const items = [...hit.map(m => ({m, k: 'HIT-6', v: Number(m[1]), sev: Number(m[1]) >= 60, ok: Number(m[1]) >= 36 && Number(m[1]) <= 78})), ...midas.map(m => ({m, k: 'MIDAS', v: Number(m[1]), sev: Number(m[1]) >= 21, ok: Number(m[1]) <= 270}))].filter(x => {
    const c = coreContextOf(doc, x.m.index, x.m.index + x.m[0].length, {}); return !c.family && !c.negated && !c.noInfo;
  });
  if (!items.length) return [];
  const sup = items.map(x => ({text: `${x.k} ${x.v}`, rule: x.sev ? 'grado severo' : 'por debajo del corte severo'}));
  const sev = items.find(x => x.sev && x.ok);
  const first = sev || items[0], ev = evidenceOf(doc, first.m.index, first.m.index + first.m[0].length, null);
  if (sev) return [api.derived('impacto_discapacidad', {rule: 'impacto_discapacidad.severo', value: 'severo', derived: false, review: false, evidence: ev, supporting: sup, reason: `${sev.k} ${sev.v}: grado severo según el modelo (HIT-6 ≥60 y/o MIDAS ≥21; no acumula doble puntuación).`})];
  return [api.derived('impacto_discapacidad', {rule: 'impacto_discapacidad.sin-severo', value: null, review: true, evidence: ev, supporting: sup, reason: `${items.map(x => `${x.k} ${x.v}`).join(' / ')}: no alcanza el grado severo; el modelo no fija cortes para moderado/sustancial [PENDIENTE: cortes]. Seleccione el grado.`})];
}

// ---- IMC a partir de peso y talla (fórmula estándar; derivado) ----------------------------------------------------------
function bmiProposals(doc, api) {
  if (/\b(?:imc|indice de masa corporal)\b\s*(?:de|=|:|es|actual)?\s*\d/.test(doc.t)) return [];
  const w = doc.t.match(/\bpeso\b[^.;\d]{0,10}(\d{2,3}(?:[.,]\d)?)\s*kg\b|\b(\d{2,3}(?:[.,]\d)?)\s*kg\b/), h = doc.t.match(/\b(?:talla|altura)\b[^.;\d]{0,10}(\d(?:[.,]\d{1,2})|\d{3})\s*(m|cm)?\b/);
  if (!w || !h) return [];
  const kg = Number((w[1] || w[2]).replace(',', '.')); let hh = Number(h[1].replace(',', '.')); if (hh > 3) hh /= 100;
  if (!(kg >= 25 && kg <= 300 && hh >= 1 && hh <= 2.5)) return [];
  const imc = kg / (hh * hh);
  return [api.derived('peso_estado_nutricional', {rule: 'peso_estado_nutricional.calculado', value: imc > 30 ? 'imc_mayor_30' : 'imc_hasta_30', review: Math.abs(imc - 30) < 0.5, evidence: evidenceOf(doc, w.index, w.index + w[0].length, null), reason: `IMC calculado = ${imc.toFixed(1)} (peso ${kg} kg, talla ${hh.toFixed(2)} m). Corte del modelo: >30.${Math.abs(imc - 30) < 0.5 ? ' Muy próximo al corte: confirmar.' : ''}`})];
}

// ---- Comorbilidad no psiquiátrica: categorías excluyentes; cardiovascular prevalece ----------------------------------------
const CARDIO_RE = /\b(?:hipertension(?: arterial)?|hta|infarto(?: agudo)? de miocardio|infarto|iam|ictus|acv|accidente cerebrovascular|comorbilidad(?:es)? cardiovascular(?:es)?|enfermedad cardiovascular)\b/g;
const CARDIO_VAGUE = /\b(?:cardiopatia(?: isquemica)?|angina|enfermedad coronaria|ateroesclerosis|arteriopatia|ait)\b/g;
const PAIN_RE = /\bdolor cronico\b/g, PAIN_VAGUE = /\b(?:fibromialgia|dolor neuropatico|lumbalgia cronica|artrosis)\b/g;
function comorbNonPsych(doc, api, opts) {
  const scan = re => [...doc.t.matchAll(re)].map(m => ({m, c: coreContextOf(doc, m.index, m.index + m[0].length, {referenceDate: opts.referenceDate})})).filter(x => !x.c.family && !x.c.noInfo && !/riesgo cardiovascular|factor(?:es)? de riesgo/.test(sentenceText(doc, x.m.index)));
  const live = x => !x.c.negated && !x.c.uncertain && !x.c.resolved && !x.c.historical;
  const cardio = scan(CARDIO_RE), cardioV = scan(CARDIO_VAGUE), pain = scan(PAIN_RE), painV = scan(PAIN_VAGUE);
  const ev = x => evidenceOf(doc, x.m.index, x.m.index + x.m[0].length, null);
  const sup = arr => arr.map(x => ({text: x.m[0], rule: x.c.negated ? 'negado' : 'mención'}));
  const D = (value, review, reason, x, arr) => api.derived('comorbilidades_no_psiquiatricas', {rule: `comorbilidades_no_psiquiatricas.${value || 'revision'}`, value, review, derived: false, evidence: ev(x), reason, supporting: sup(arr)});
  const cA = cardio.filter(live), pA = pain.filter(live);
  const all = [...cardio, ...cardioV, ...pain, ...painV];
  if (cA.length) return [D('cardiovascular', false, `«${cA[0].m[0]}»: comorbilidad cardiovascular del modelo (prevalece sobre dolor crónico).`, cA[0], all)];
  const doubtful = [...cardio.filter(x => !live(x) && !x.c.negated), ...cardioV, ...pain.filter(x => !live(x) && !x.c.negated), ...painV];
  if (doubtful.length) return [D(null, true, `«${doubtful[0].m[0]}»: mención no firme (antecedente, duda o diagnóstico que el modelo no enumera); confirmar si cuenta como comorbilidad cardiovascular o dolor crónico.`, doubtful[0], all)];
  if (pA.length) {
    const cardioDenied = cardio.some(x => x.c.negated);
    return [D('dolor_cronico', !cardioDenied, cardioDenied ? 'Dolor crónico sin comorbilidad cardiovascular (negada).' : 'Dolor crónico documentado: es el mínimo; no consta que se hayan descartado hipertensión, infarto o ictus (puntuarían más).', pA[0], all)];
  }
  const negC = cardio.filter(x => x.c.negated), negP = pain.filter(x => x.c.negated);
  if (negC.length && negP.length) return [D('no', true, 'Hipertensión/infarto/ictus y dolor crónico negados; confirmar que no existen otras comorbilidades cardiovasculares del modelo.', negC[0], all)];
  return [];
}

// ---- Fracasos terapéuticos por recuento de preventivos fallidos (mínimo) ---------------------------------------------------
function failuresFromDrugs(doc, api, opts) {
  if (/\b(?:\d+|un|uno|una|dos|tres|cuatro|cinco)\s+fracasos?\b|\bsin fracasos?\b|\bfracasos?\s+(?:a|de|con|ante)\s+(?:\d+|un|dos|tres|cuatro|cinco)\b/.test(doc.t)) return [];
  const names = new Map(); let first = null;
  for (const m of doc.t.matchAll(new RegExp('\\b(' + PREV_DRUGS + ')\\b', 'g'))) {
    const s = sentenceText(doc, m.index);
    if (!/\b(?:fracaso|fracasa|ineficacia|ineficaz|inefectiv\w+|no respuesta|sin respuesta|no responde|no respondedor|refractari\w+|falta de eficacia|suspendido por (?:ineficacia|falta de eficacia))\b/.test(s)) continue;
    const c = coreContextOf(doc, m.index, m.index + m[0].length, {referenceDate: opts.referenceDate});
    if (c.family || c.negated || c.uncertain || c.noInfo) continue;
    const key = m[1].replace(/^(?:botox|toxina botulinica)$/, 'onabotulinumtoxina').replace('acido valproico', 'valproato');
    if (!names.has(key)) names.set(key, m); first = first || m;
  }
  if (!names.size) return [];
  const n = names.size, value = n >= 3 ? 'tres_o_mas' : n === 2 ? 'dos' : 'uno';
  return [api.derived('fracasos_anti_cgrp', {rule: 'fracasos_anti_cgrp.recuento', value, review: true, evidence: evidenceOf(doc, first.index, first.index + first[0].length, null), supporting: [...names.entries()].map(([k, m]) => ({text: k, rule: 'fracaso documentado'})),
    reason: `${n} preventivo(s) con fracaso/ineficacia documentado (${[...names.keys()].join(', ')}): es un mínimo; otros fracasos no mencionados no se pueden descartar y el modelo no precisa si cuenta solo anti-CGRP [PENDIENTE].`})];
}

// ---- Sexo masculino ⇒ sin embarazo (derivado) ---------------------------------------------------------------------------------
function reproFromSex(doc, api) {
  const m = doc.t.match(/\b(?:varon|hombre|sexo masculino|paciente masculino)\b/);
  if (!m || /\bembarazad|gestante|embarazo|lactancia/.test(doc.t)) return [];
  return [api.derived('situacion_reproductiva', {rule: 'situacion_reproductiva.sexo', value: 'no_aplica', review: false, evidence: evidenceOf(doc, m.index, m.index + m[0].length, null), reason: 'Sexo masculino registrado: sin embarazo ni lactancia (derivado; confirmar si el registro de sexo y el género difieren).'})];
}

const ANTI_SC = new Set(['erenumab', 'fremanezumab', 'galcanezumab']);
const ORAL_PREV = new Set(['topiramato', 'propranolol', 'amitriptilina', 'flunarizina', 'candesartan', 'valproato', 'venlafaxina', 'atogepant']);
const ISMP_SUBSET = /(anticoagul|antivitamina|ACOD|heparina|insulina|opioid|metotrexato|antiarritmico|glucosido)/i;

export const adapter = {
  id: 'cmo-migrana', name: 'SIAF-CMO Migraña', version: ADAPTER_VERSION,
  vocabulary: ['embarazada', 'migrana', 'cronica', 'episodica', 'ansiedad', 'depresion', 'hipertension', 'adherencia', 'fracaso', 'preventivo', 'cefalea', 'cafeina', 'insomnio', 'tratamiento', 'efectos', 'adversos'],
  variables,
  derive({doc, opts}, api) { return [...impactProposals(doc, api), ...bmiProposals(doc, api), ...comorbNonPsych(doc, api, opts), ...failuresFromDrugs(doc, api, opts), ...reproFromSex(doc, api)]; },
  fromMeds(meds, api) {
    const FAILED = /\b(?:fracaso|fracasa|ineficacia|ineficaz|suspend\w+|retirad\w+|previo|previamente|sin respuesta|no responde)\b/;
    const out = [], active = meds.entries.filter(e => e.status === 'active' && !FAILED.test(sentenceText(api.doc, e.start)));
    const ev = e => evidenceOf(api.doc, e.start, e.end, null);
    const sc = active.filter(e => (e.principles || []).some(p => ANTI_SC.has(p))), iv = active.filter(e => (e.principles || []).includes('eptinezumab')), oral = active.filter(e => (e.principles || []).some(p => ORAL_PREV.has(p))), tox = active.filter(e => (e.principles || []).includes('onabotulinumtoxina'));
    const cats = [sc.length && 'subcutanea', iv.length && 'intravenosa', (oral.length || tox.length) && 'oral'].filter(Boolean);
    const names = e => e.product;
    if (cats.length === 1 && cats[0] !== 'oral') { const arr = cats[0] === 'subcutanea' ? sc : iv; out.push(api.derived('via_administracion', {rule: `via_administracion.${cats[0]}`, value: cats[0], derived: false, review: false, evidence: ev(arr[0]), reason: `${names(arr[0])}: anticuerpo anti-CGRP de vía ${cats[0] === 'subcutanea' ? 'subcutánea' : 'intravenosa'}, específico de migraña.`})); }
    else if (cats.length === 1 && cats[0] === 'oral' && !tox.length) out.push(api.derived('via_administracion', {rule: 'via_administracion.oral', value: 'oral', review: true, evidence: ev(oral[0]), reason: `${names(oral[0])}: fármaco oral usado como preventivo de migraña pero también en otras indicaciones; confirmar que es el preventivo (derivado).`}));
    else if (cats.length > 1) out.push(api.derived('via_administracion', {rule: 'via_administracion.varias', value: cats.includes('subcutanea') ? 'subcutanea' : 'intravenosa', review: true, evidence: ev((sc[0] || iv[0])), reason: `Preventivos de varias vías (${cats.join(', ')}): las categorías son excluyentes y el modelo no indica cuál prevalece; se muestra la de mayor puntuación [PENDIENTE].`}));
    else if (tox.length) out.push(api.derived('via_administracion', {rule: 'via_administracion.toxina', value: null, review: true, evidence: ev(tox[0]), reason: `${names(tox[0])}: la toxina botulínica se administra por inyección y no encaja sin ambigüedad en oral/intravenosa/subcutánea [PENDIENTE: categoría del modelo].`}));
    for (const e of active.filter(e => ISMP_SUBSET.test(e.class || ''))) out.push(api.derived('medicamentos_alto_riesgo', {rule: 'medicamentos_alto_riesgo.clase', value: 'si', review: true, evidence: ev(e), reason: `${e.product} (${e.class}): posible medicamento de alto riesgo; la lista ISMP-España no está incorporada [PENDIENTE: verificación].`}));
    return out;
  },
  uncertainty: null
};

/** Incertidumbre con el motor ORIGINAL scoreCase(). Excluye «menor de 18» (modelo pediátrico) del dominio. */
export function withCase(scoreCase) {
  const domain = Object.fromEntries(VARIABLES.map(v => [v.id, v.options.map(o => o.id).filter(id => !(v.id === 'edad' && id === 'menor_18'))]));
  return {...adapter, uncertainty: {domain, levelOrder: [3, 2, 1],
    evaluate: values => { const r = scoreCase(values); return {score: r.total, level: r.finalPriority}; }}};
}
