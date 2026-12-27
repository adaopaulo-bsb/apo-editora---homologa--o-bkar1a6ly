/* Gera o PDF do Raio-X no próprio navegador, sem biblioteca nem servidor.
   PDF simples (A4, Helvetica) com títulos, parágrafos, listas e quebra de página. */
import { explicacaoDaNota, leituraDaNota } from '@/lib/editorial'

export interface ResultadoPdf {
  resumo?: string
  nota?: number | string
  pontos_fortes?: string[]
  ajustes?: string[]
  antes_depois?: { antes?: string; depois?: string; motivo?: string }
  proximo_passo?: string
}

type Medidor = (texto: string, negrito: boolean, tamanho: number) => number

const LARGURA = 595
const ALTURA = 842
const MARGEM = 56
const UTIL = LARGURA - 2 * MARGEM

// Caracteres fora do Latin-1 que a codificação WinAnsi (cp1252) conhece
const CP1252: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
}

function paraBytes(texto: string): string {
  let saida = ''
  for (const ch of texto.normalize('NFC')) {
    const c = ch.codePointAt(0) ?? 63
    let b = 63
    if (c === 0x09 || c === 0xa0) b = 32
    else if (c >= 32 && c < 127) b = c
    else if (c >= 0xa1 && c <= 0xff) b = c
    else if (CP1252[c]) b = CP1252[c]
    const s = String.fromCharCode(b)
    saida += s === '(' || s === ')' || s === '\\' ? '\\' + s : s
  }
  return saida
}

function medidorDoNavegador(): Medidor {
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = document.createElement('canvas').getContext('2d')
  } catch {
    ctx = null
  }
  return (texto, negrito, tamanho) => {
    if (!ctx) return texto.length * tamanho * 0.52
    ctx.font = `${negrito ? 'bold ' : ''}${tamanho}px Arial, Helvetica, sans-serif`
    return ctx.measureText(texto).width
  }
}

function quebrar(
  texto: string,
  negrito: boolean,
  tamanho: number,
  largura: number,
  medir: Medidor,
) {
  const linhas: string[] = []
  for (const paragrafo of texto.replace(/\r/g, '').split('\n')) {
    let atual = ''
    for (const palavra of paragrafo.split(/\s+/).filter(Boolean)) {
      const tentativa = atual ? `${atual} ${palavra}` : palavra
      if (!atual || medir(tentativa, negrito, tamanho) <= largura) {
        atual = tentativa
      } else {
        linhas.push(atual)
        atual = palavra
      }
    }
    linhas.push(atual)
  }
  return linhas
}

export interface LogoPdf {
  /** Bytes de um JPEG (um caractere por byte) */
  dados: string
  largura: number
  altura: number
}

const CONTATOS = [
  { nome: 'Adão Paulo Oliveira', exibir: '(61) 99965-6652', telefone: '5561999656652' },
  { nome: 'Tati Rocha', exibir: '(61) 99939-5260', telefone: '5561999395260' },
]

export function montarPdfRaioX(
  titulo: string,
  r: ResultadoPdf,
  medir: Medidor = medidorDoNavegador(),
  logo: LogoPdf | null = null,
): Uint8Array<ArrayBuffer> {
  const links: { pagina: number; rect: number[]; uri: string }[] = []
  const paginas: string[][] = [[]]
  let y = ALTURA - MARGEM
  const pag = () => paginas[paginas.length - 1]
  const novaPagina = () => {
    paginas.push([])
    y = ALTURA - MARGEM
  }
  const garantir = (h: number) => {
    if (y - h < MARGEM + 20) novaPagina()
  }
  const texto = (t: string, x: number, tam: number, negrito: boolean, cor = '0.08 0.08 0.08') => {
    pag().push(
      `BT ${cor} rg /${negrito ? 'F2' : 'F1'} ${tam} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${paraBytes(t)}) Tj ET`,
    )
  }
  const bloco = (t: string, tam: number, negrito: boolean, recuo = 0, depois = 8, cor?: string) => {
    const ent = tam * 1.38
    for (const linha of quebrar(t, negrito, tam, UTIL - recuo, medir)) {
      garantir(ent)
      y -= ent
      texto(linha, MARGEM + recuo, tam, negrito, cor)
    }
    y -= depois
  }
  const titulo2 = (t: string) => {
    garantir(40)
    y -= 6
    bloco(t, 14, true, 0, 4)
  }
  const item = (t: string) => {
    const ent = 11 * 1.38
    const linhas = quebrar(t, false, 11, UTIL - 16, medir)
    linhas.forEach((linha, i) => {
      garantir(ent)
      y -= ent
      if (i === 0) texto('-', MARGEM + 4, 11, true)
      texto(linha, MARGEM + 16, 11, false)
    })
    y -= 4
  }

  if (logo) {
    const alt = 44
    const larg = (logo.largura / logo.altura) * alt
    pag().push(`q ${larg.toFixed(2)} 0 0 ${alt} ${MARGEM} ${(y - alt).toFixed(2)} cm /Im1 Do Q`)
    y -= alt + 8
  }
  bloco('APO EDITORA · ANÁLISE PRÉVIA', 9, true, 0, 2, '0.89 0.29 0.12')
  bloco(`Raio-X de “${titulo}”`, 20, true, 0, 10)

  if (r.nota !== undefined) {
    const leitura = leituraDaNota(r.nota)
    const rotulo = `Nota de prontidão: ${r.nota}/10${leitura ? ` — ${leitura}` : ''}`
    const larg = Math.min(UTIL, medir(rotulo, true, 12) + 24)
    garantir(34)
    pag().push(
      `1 0.78 0.15 rg 0.08 0.08 0.08 RG 1.5 w ${MARGEM} ${(y - 26).toFixed(2)} ${larg.toFixed(2)} 26 re B`,
    )
    y -= 17
    texto(rotulo, MARGEM + 12, 12, true)
    y -= 21
    const explicacao = explicacaoDaNota(r.nota)
    if (explicacao) bloco(explicacao, 9.5, false, 0, 10, '0.3 0.3 0.3')
  }
  if (r.resumo) bloco(r.resumo, 11, false)
  if (r.pontos_fortes?.length) {
    titulo2('Pontos fortes')
    r.pontos_fortes.forEach(item)
  }
  if (r.ajustes?.length) {
    titulo2('Ajustes sugeridos')
    r.ajustes.forEach(item)
  }
  if (r.antes_depois?.antes && r.antes_depois?.depois) {
    // Antes e Depois ficam juntos na mesma página, em dois quadros, para comparar de relance
    const ent = 11 * 1.38
    const PAD = 10
    const linhasAntes = quebrar(r.antes_depois.antes, false, 11, UTIL - 2 * PAD, medir)
    const linhasDepois = quebrar(r.antes_depois.depois, true, 11, UTIL - 2 * PAD, medir)
    const altura = (n: number) => PAD + 12 + n * ent + PAD
    const linhasMotivo = r.antes_depois.motivo
      ? quebrar(r.antes_depois.motivo, false, 10, UTIL, medir)
      : []
    const total =
      40 +
      altura(linhasAntes.length) +
      8 +
      altura(linhasDepois.length) +
      8 +
      linhasMotivo.length * 14
    garantir(total)
    titulo2('Um parágrafo seu, com um ajuste de editor')
    const quadro = (rotulo: string, linhas: string[], negrito: boolean, fundo: string) => {
      const h = altura(linhas.length)
      pag().push(
        `${fundo} rg 0.08 0.08 0.08 RG 1.5 w ${MARGEM} ${(y - h).toFixed(2)} ${UTIL} ${h.toFixed(2)} re B`,
      )
      y -= PAD + 8
      texto(rotulo, MARGEM + PAD, 8.5, true, '0.4 0.4 0.4')
      y -= 4
      for (const linha of linhas) {
        y -= ent
        texto(linha, MARGEM + PAD, 11, negrito)
      }
      y -= PAD + 8
    }
    quadro('ANTES', linhasAntes, false, '1 0.96 0.9')
    quadro('DEPOIS', linhasDepois, true, '1 0.88 0.54')
    if (r.antes_depois.motivo) bloco(r.antes_depois.motivo, 10, false, 0, 8, '0.3 0.3 0.3')
  }
  if (r.proximo_passo) {
    titulo2('Próximo passo sugerido')
    bloco(r.proximo_passo, 11, false)
  }

  // Convite final, com o WhatsApp dos editores (cada linha é um link)
  garantir(90)
  y -= 10
  bloco('Quer conversar sobre a sua obra?', 14, true, 0, 2)
  bloco('Fale com um editor da APO pelo WhatsApp:', 11, false, 0, 4)
  for (const c of CONTATOS) {
    const linha = `${c.nome}: ${c.exibir}`
    garantir(20)
    y -= 11 * 1.38
    texto(linha, MARGEM, 11, true, '0.12 0.36 0.64')
    links.push({
      pagina: paginas.length - 1,
      rect: [MARGEM, y - 3, MARGEM + medir(linha, true, 11), y + 11],
      uri: `https://wa.me/${c.telefone}`,
    })
    y -= 4
  }

  // Monta o arquivo: 1 catálogo, 2 páginas, 3 e 4 fontes, depois (página, conteúdo) por folha
  const objetos: string[] = []
  const total = paginas.length
  const idPagina = (i: number) => 5 + i * 2
  const idLogo = 5 + total * 2
  objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objetos[2] = `<< /Type /Pages /Kids [${paginas.map((_, i) => `${idPagina(i)} 0 R`).join(' ')}] /Count ${total} >>`
  objetos[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objetos[4] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  const anotacoes = (i: number) => {
    const da = links.filter((l) => l.pagina === i)
    if (!da.length) return ''
    return `/Annots [${da
      .map(
        (l) =>
          `<< /Type /Annot /Subtype /Link /Rect [${l.rect.map((n) => n.toFixed(2)).join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${l.uri}) >> >>`,
      )
      .join(' ')}] `
  }
  paginas.forEach((cmds, i) => {
    const rodape = `BT 0.4 0.4 0.4 rg /F1 8 Tf ${MARGEM} 32 Td (${paraBytes(`APO Editora · Raio-X prévio · página ${i + 1} de ${total}`)}) Tj ET`
    const conteudo = [...cmds, rodape].join('\n')
    objetos[idPagina(i)] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${LARGURA} ${ALTURA}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >>${logo ? ` /XObject << /Im1 ${idLogo} 0 R >>` : ''} >> ` +
      `${anotacoes(i)}/Contents ${idPagina(i) + 1} 0 R >>`
    objetos[idPagina(i) + 1] = `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`
  })

  if (logo) {
    objetos[idLogo] =
      `<< /Type /XObject /Subtype /Image /Width ${logo.largura} /Height ${logo.altura} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.dados.length} >>\n` +
      `stream\n${logo.dados}\nendstream`
  }

  let arq = '%PDF-1.4\n'
  const posicoes: number[] = []
  for (let n = 1; n < objetos.length; n++) {
    posicoes[n] = arq.length
    arq += `${n} 0 obj\n${objetos[n]}\nendobj\n`
  }
  const xref = arq.length
  arq += `xref\n0 ${objetos.length}\n0000000000 65535 f \n`
  for (let n = 1; n < objetos.length; n++)
    arq += `${String(posicoes[n]).padStart(10, '0')} 00000 n \n`
  arq += `trailer\n<< /Size ${objetos.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`

  const bytes = new Uint8Array(arq.length)
  for (let i = 0; i < arq.length; i++) bytes[i] = arq.charCodeAt(i) & 0xff
  return bytes
}
