import { useCallback, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'

type Servico = {
  id: string
  codigo: string
  nome: string
  unidade: string
  cotacao: boolean
  min: number | null
  max: number | null
  prazoMin: number
  prazoMax: number
}
type Item = Servico & { quantidade: number; subtotalMin: number | null; subtotalMax: number | null }
type Plano = {
  medicaoAutomatica?: boolean
  palavras: number
  caracteres: number
  laudas: number
  paginas: number
  exemplares: number
  itens: Item[]
  minimo: number
  maximo: number
  abate: boolean
  pendentes: number
}
type Proposta = {
  itens: (Item & { valor: number; prazo: number })[]
  total: number
  abatimento: number
  observacao: string
}
type Registro = {
  id: string
  estado: string
  revisao: number
  estimativa: string
  proposta?: string
  comentario?: string
  validade?: string
}
type Contexto = {
  medicaoAutomatica: boolean
  palavras: number
  caracteres: number
  paginas: number
  nota: number | null
  raioX: string
  contratados: string[]
  nivelSugerido: number
}
const rotulos: Record<string, string> = {
  solicitado: 'Em validação editorial',
  validado: 'Aguardando o autor',
  ajustes: 'Ajustes solicitados',
  aceito: 'Aceito pelo autor',
  recusado: 'Recusado',
}
const moeda = (n: number) =>
  (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const campo =
  'w-full rounded-[4px_14px_4px_14px] border-2 border-[#141414] bg-white px-3 py-2 text-base min-w-0 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-[#141414]'
const botao =
  'botao-pop min-h-[48px] rounded-[4px_18px_4px_18px] border-[3px] border-[#141414] bg-[#FFC727] px-4 py-2 font-extrabold shadow-[3px_3px_0_#141414] disabled:opacity-50 max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]'
const secundario =
  'min-h-[44px] rounded-[4px_14px_4px_14px] border-2 border-[#141414] bg-white px-3 py-2 font-bold disabled:opacity-50 max-w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#141414]'
const prep = ['preparacao_nivel_1', 'preparacao_nivel_2', 'preparacao_nivel_3']
const parecer = (c: string) => c.startsWith('parecer_')
const readJson = <T,>(s?: string): T | null => {
  try {
    return s ? (JSON.parse(s) as T) : null
  } catch {
    return null
  }
}

function Estimativa({ plano }: { plano: Plano }) {
  return (
    <div className="space-y-2 rounded-[4px_18px_4px_18px] border-2 border-[#141414] bg-white p-3">
      <p className="font-extrabold">Estimativa preliminar — não é proposta de contratação</p>
      <p className="text-sm">
        Cadastro e Raio-X gratuito: {moeda(0)}. {plano.laudas} laudas de 1.800 caracteres,{' '}
        {plano.medicaoAutomatica
          ? 'calculadas sobre a extração integral do manuscrito.'
          : 'calculadas sobre o tamanho informado, sujeito à conferência.'}
      </p>
      <ul className="divide-y divide-dashed divide-[#141414]/30">
        {plano.itens.map((i) => (
          <li key={i.codigo} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
            <span>
              {i.nome} · {i.quantidade} {i.unidade}
            </span>
            <strong>
              {i.cotacao || i.subtotalMin === null || i.subtotalMax === null
                ? 'Sob cotação'
                : moeda(i.subtotalMin) + ' a ' + moeda(i.subtotalMax)}
            </strong>
          </li>
        ))}
      </ul>
      {plano.abate && (
        <p className="text-sm">
          Parecer descontado por contratação do pacote editorial completo, sem desconto de
          impressão.
        </p>
      )}
      <p className="border-t-2 border-[#141414] pt-2 font-extrabold">
        {plano.pendentes ? 'Subtotal dos itens precificados' : 'Total estimado'}:{' '}
        {moeda(plano.minimo)} a {moeda(plano.maximo)}
      </p>
      {!!plano.pendentes && (
        <p className="text-sm">
          {plano.pendentes} serviço(s) ainda pendente(s) de cotação; não estão incluídos no
          subtotal.
        </p>
      )}
    </div>
  )
}

function Validacao({
  registro,
  plano,
  ocupado,
  executar,
}: {
  registro: Registro
  plano: Plano
  ocupado: boolean
  executar: (dados: Record<string, unknown>) => Promise<void>
}) {
  const anterior = readJson<Proposta>(registro.proposta)
  const [valores, setValores] = useState(() =>
    Object.fromEntries(
      plano.itens.map((s) => [
        s.codigo,
        anterior?.itens.find((i) => i.codigo === s.codigo)?.valor !== undefined
          ? String((anterior.itens.find((i) => i.codigo === s.codigo)!.valor / 100).toFixed(2))
          : s.subtotalMin === null
            ? ''
            : (s.subtotalMin / 100).toFixed(2),
      ]),
    ),
  )
  const [prazos, setPrazos] = useState(() =>
    Object.fromEntries(
      plano.itens.map((s) => [
        s.codigo,
        String(anterior?.itens.find((i) => i.codigo === s.codigo)?.prazo || s.prazoMax || ''),
      ]),
    ),
  )
  const [quantidades, setQuantidades] = useState(() =>
    Object.fromEntries(
      plano.itens.map((s) => [
        s.codigo,
        String(anterior?.itens.find((i) => i.codigo === s.codigo)?.quantidade || s.quantidade),
      ]),
    ),
  )
  const [nota, setNota] = useState(anterior?.observacao || '')
  const [confirmado, setConfirmado] = useState(false)
  const itens = plano.itens.map((s) => ({
    codigo: s.codigo,
    valor: Math.round(Number(valores[s.codigo]) * 100),
    prazo: Number(prazos[s.codigo]),
    quantidade: Number(quantidades[s.codigo]),
  }))
  const valido = itens.every(
    (i) =>
      Number.isSafeInteger(i.valor) &&
      i.valor > 0 &&
      Number.isSafeInteger(i.prazo) &&
      i.prazo > 0 &&
      Number.isSafeInteger(i.quantidade) &&
      i.quantidade > 0 &&
      i.quantidade <= 100000,
  )
  const abate = plano.abate ? itens.find((i) => parecer(i.codigo))?.valor || 0 : 0
  const total = itens.reduce((n, i) => n + i.valor, 0) - abate
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void executar({
          acao: 'validar',
          orcamento: registro.id,
          revisao: registro.revisao,
          itens,
          comentario: nota,
          confirmado,
        })
      }}
      className="space-y-3"
    >
      <p className="font-bold">Conferência editorial de valores totais e prazos</p>
      <p className="text-sm">
        Verifique a extensão integral, a unidade de cobrança, a complexidade e o escopo. Ajuste o
        total de cada serviço e informe valores para todos os itens sob cotação. Os preços iniciais
        não são vinculantes.
      </p>
      {plano.itens.map((s) => (
        <div key={s.codigo} className="rounded-md border border-[#141414]/40 bg-white p-3">
          <p className="font-bold">
            {s.nome} · {s.quantidade} {s.unidade}
          </p>
          {!['fixo', 'obra', 'pacote'].includes(s.unidade) && (
            <label className="block text-sm font-bold">
              Quantidade conferida ({s.unidade})
              <input
                className={campo}
                type="number"
                min="1"
                max="100000"
                value={quantidades[s.codigo]}
                onChange={(e) => {
                  setQuantidades({ ...quantidades, [s.codigo]: e.target.value })
                  setConfirmado(false)
                }}
              />
            </label>
          )}
          <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-2">
            <label className="text-sm font-bold">
              Valor total do serviço (R$)
              <input
                className={campo}
                type="number"
                min="0.01"
                step="0.01"
                required
                value={valores[s.codigo]}
                onChange={(e) => {
                  setValores({ ...valores, [s.codigo]: e.target.value })
                  setConfirmado(false)
                }}
              />
            </label>
            <label className="text-sm font-bold">
              Prazo em dias úteis
              <input
                className={campo}
                type="number"
                min="1"
                max="3650"
                required
                value={prazos[s.codigo]}
                onChange={(e) => {
                  setPrazos({ ...prazos, [s.codigo]: e.target.value })
                  setConfirmado(false)
                }}
              />
            </label>
          </div>
        </div>
      ))}
      <label className="block text-sm font-bold">
        Escopo, entregáveis, condições e observações ao autor
        <textarea
          className={campo}
          value={nota}
          maxLength={4000}
          onChange={(e) => { setNota(e.target.value); setConfirmado(false) }}
          rows={3}
        />
      </label>
      {valido && (
        <p className="font-extrabold">
          Total da proposta: {moeda(total)}{' '}
          {abate > 0 && <span className="font-normal">(abatimento: {moeda(abate)})</span>}
        </p>
      )}
      <label className="flex items-start gap-2 text-sm font-bold">
        <input
          type="checkbox"
          checked={confirmado}
          onChange={(e) => setConfirmado(e.target.checked)}
        />{' '}
        Conferi o manuscrito integral, quantidades, escopo, preços, prazos e eventuais créditos
        anteriores. A proposta está pronta para o autor.
      </label>
      <button className={botao} disabled={ocupado || !confirmado || !valido} type="submit">
        Validar e disponibilizar proposta
      </button>
    </form>
  )
}

function Responder({
  registro,
  proposta,
  ocupado,
  executar,
}: {
  registro: Registro
  proposta: Proposta
  ocupado: boolean
  executar: (dados: Record<string, unknown>) => Promise<void>
}) {
  const [confirma, setConfirma] = useState(false)
  const [comentario, setComentario] = useState('')
  const enviar = (acao: string) =>
    executar({
      acao,
      orcamento: registro.id,
      revisao: registro.revisao,
      confirmado: confirma,
      comentario,
    })
  const vencida =
    !!registro.validade && Date.parse(registro.validade.replace(' ', 'T')) < Date.now()
  return (
    <div className="space-y-3">
      <p className="text-sm">
        Validade:{' '}
        {registro.validade
          ? new Date(registro.validade.replace(' ', 'T')).toLocaleDateString('pt-BR')
          : '—'}
        . O aceite registra os serviços; pagamento e formalização ocorrem com a equipe, fora do
        aplicativo.
      </p>
      {vencida ? (
        <p className="font-bold">Prazo de validade encerrado. Peça atualização.</p>
      ) : (
        <label className="flex items-start gap-2 text-sm font-bold">
          <input
            type="checkbox"
            checked={confirma}
            onChange={(e) => setConfirma(e.target.checked)}
          />{' '}
          Li a proposta e aceito o escopo e o total de {moeda(proposta.total)}.
        </label>
      )}
      <button
        className={botao}
        type="button"
        disabled={!confirma || ocupado || vencida}
        onClick={() => void enviar('aceitar')}
      >
        Aceitar proposta
      </button>
      <label className="block text-sm font-bold">
        Comentário ou ajuste solicitado
        <textarea
          className={campo}
          rows={2}
          maxLength={4000}
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          className={secundario}
          type="button"
          disabled={ocupado || !comentario.trim()}
          onClick={() => void enviar('ajustes')}
        >
          Pedir ajustes no orçamento
        </button>
        <button
          className={secundario}
          type="button"
          disabled={ocupado}
          onClick={() => void enviar('recusar')}
        >
          Recusar proposta
        </button>
      </div>
    </div>
  )
}

export default function OrcamentoComercial({
  obraId,
  editorial = false,
  onMudou,
}: {
  obraId: string
  editorial?: boolean
  onMudou?: () => void | Promise<void>
}) {
  const [ctx, setCtx] = useState<Contexto | null>(null)
  const [catalogo, setCatalogo] = useState<Servico[]>([])
  const [registros, setRegistros] = useState<Registro[]>([])
  const [palavras, setPalavras] = useState('')
  const [caracteres, setCaracteres] = useState('')
  const [paginas, setPaginas] = useState('')
  const [exemplares, setExemplares] = useState('')
  const [selecionados, setSelecionados] = useState<string[]>([])
  const [plano, setPlano] = useState<Plano | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [carregando, setCarregando] = useState(true)
  const carregar = useCallback(
    async (inicial = false) => {
      try {
        const [dados, historico] = await Promise.all([
          pb.send<{ contexto: Contexto; catalogo: Servico[] }>(
            `/backend/v1/orcamentos/${obraId}/acao`,
            { method: 'POST', body: { acao: 'contexto' }, requestKey: null },
          ),
          pb.collection('apo_orcamentos').getFullList<Registro>({
            filter: pb.filter('obra = {:id}', { id: obraId }),
            sort: '-created',
            requestKey: null,
          }),
        ])
        setCtx(dados.contexto)
        setCatalogo(dados.catalogo)
        setRegistros(historico)
        if (inicial) {
          setPalavras(String(dados.contexto.palavras || ''))
          setCaracteres(String(dados.contexto.caracteres || ''))
          setPaginas(String(dados.contexto.paginas || ''))
          setSelecionados(dados.contexto.contratados.some(parecer) ? [] : ['parecer'])
        }
      } catch (e) {
        setErro(getErrorMessage(e))
      } finally {
        setCarregando(false)
      }
    },
    [obraId],
  )
  useEffect(() => {
    void carregar(true)
  }, [carregar])
  const executar = async (dados: Record<string, unknown>) => {
    setOcupado(true)
    setErro('')
    setAviso('')
    try {
      const r = await pb.send<{ plano?: Plano; message?: string }>(
        `/backend/v1/orcamentos/${obraId}/acao`,
        { method: 'POST', body: dados, requestKey: null },
      )
      if (r.plano) setPlano(r.plano)
      else {
        setPlano(null)
        setAviso(r.message || 'Operação concluída.')
        await carregar()
        await onMudou?.()
      }
    } catch (e) {
      setErro(getErrorMessage(e))
      if (dados.acao !== 'simular') await carregar()
    } finally {
      setOcupado(false)
    }
  }
  const valores = {
    palavras: Number(palavras),
    caracteres: Number(caracteres),
    paginas: Number(paginas),
    exemplares: Number(exemplares),
    servicos: selecionados,
  }
  const mudar = (c: string) => {
    setPlano(null)
    setSelecionados((old) =>
      old.includes(c)
        ? old.filter((x) => x !== c)
        : [...old.filter((x) => !prep.includes(c) || !prep.includes(x)), c],
    )
  }
  const aberto = registros.some((r) => ['solicitado', 'validado', 'ajustes'].includes(r.estado))
  const jaParecer = ctx?.contratados.some(parecer)
  const jaPrep = ctx?.contratados.some((c) => prep.includes(c))
  function preencherPacote(n: number, completo: boolean) {
    setPlano(null)
    setSelecionados([
      ...(jaParecer ? [] : ['parecer']),
      ...(n && !jaPrep ? [prep[n - 1]] : []),
      ...(completo
        ? ['diagramacao', 'capa', 'isbn_ficha'].filter((c) => !ctx?.contratados.includes(c))
        : []),
    ])
  }
  return (
    <section
      id="orcamento-comercial"
      aria-label="Orçamento comercial"
      className="min-w-0 [overflow-wrap:anywhere] space-y-4 rounded-[4px_24px_4px_24px] border-[3px] border-[#141414] bg-[#FFF6E5] p-4 text-[#141414]"
    >
      <h2 className="text-2xl font-extrabold">
        {editorial ? 'Propostas comerciais' : 'Seu orçamento editorial'}
      </h2>
      {erro && (
        <p role="alert" className="font-bold text-red-800">
          {erro}{' '}
          <button className="underline min-h-[44px]" type="button" onClick={() => void carregar(true)}>
            Tentar atualizar
          </button>
        </p>
      )}
      {aviso && (
        <p role="status" className="font-bold text-green-800">
          {aviso}
        </p>
      )}
      {carregando && <p role="status">Carregando orçamento…</p>}
      {!editorial && ctx?.raioX && !aberto && (
        <div className="space-y-3">
          <p>
            Escolha os serviços que deseja. O cálculo usa as faixas de referência da editora; a
            equipe confere o manuscrito e fecha a proposta. Nenhuma cobrança nesta etapa.
          </p>
          <p className="text-sm">
            {ctx.medicaoAutomatica
              ? 'Extensão calculada automaticamente sobre o manuscrito integral. A equipe conferirá a extração antes da contratação.'
              : 'Não foi possível medir automaticamente o manuscrito. Informe a extensão integral, que será conferida pelo editor. Não use somente o trecho do Raio-X.'}
          </p>
          <div className="grid min-w-0 gap-2 sm:grid-cols-2">
            {[
              { label: 'Palavras da obra', v: palavras, set: setPalavras, auto: true },
              { label: 'Caracteres com espaços', v: caracteres, set: setCaracteres, auto: true },
              { label: 'Páginas estimadas do livro', v: paginas, set: setPaginas, auto: false },
              {
                label: 'Exemplares (se impressão)',
                v: exemplares,
                set: setExemplares,
                auto: false,
              },
            ].map((x) => (
              <label className="text-sm font-bold" key={x.label}>
                {x.label}
                <input
                  className={campo}
                  type="number"
                  min="0"
                  step="1"
                  readOnly={x.auto && ctx.medicaoAutomatica}
                  value={x.v}
                  onChange={(e) => {
                    x.set(e.target.value)
                    setPlano(null)
                  }}
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secundario} onClick={() => preencherPacote(0, false)}>
              Só parecer
            </button>
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                className={secundario}
                onClick={() => preencherPacote(n, false)}
              >
                Parecer + nível {n}
              </button>
            ))}
            <button
              type="button"
              className={secundario}
              onClick={() => preencherPacote(ctx.nivelSugerido || 1, true)}
            >
              Pacote editorial completo
            </button>
          </div>
          {ctx.nivelSugerido > 0 && (
            <p className="text-sm">
              O Raio-X sugere avaliar a preparação nível {ctx.nivelSugerido}; o editor confirmará o
              nível necessário.
            </p>
          )}
          {!jaParecer && (
            <label className="flex min-h-[44px] items-center gap-2 font-bold min-w-0">
              <input
                type="checkbox"
                checked={selecionados.includes('parecer')}
                onChange={() => mudar('parecer')}
              />{' '}
              Parecer editorial (faixa por palavras)
            </label>
          )}
          <fieldset className="space-y-1">
            <legend className="font-bold">Preparação do texto, projeto gráfico e publicação</legend>
            {catalogo
              .filter((s) => !parecer(s.codigo))
              .map((s) => (
                <label key={s.codigo} className="flex min-h-[44px] items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selecionados.includes(s.codigo)}
                    disabled={
                      ctx.contratados.includes(s.codigo) || (jaPrep && prep.includes(s.codigo))
                    }
                    onChange={() => mudar(s.codigo)}
                  />
                  {s.nome}
                  {s.cotacao ? ' — sob cotação' : ''}
                </label>
              ))}
          </fieldset>
          <button
            className={botao}
            type="button"
            disabled={ocupado || !selecionados.length}
            onClick={() => void executar({ ...valores, acao: 'simular' })}
          >
            Calcular estimativa
          </button>
          {plano && (
            <>
              <div role="status"><Estimativa plano={plano} /></div>
              <button
                className={botao}
                disabled={ocupado}
                onClick={() => void executar({ ...valores, acao: 'solicitar' })}
                type="button"
              >
                Solicitar validação do editor
              </button>
            </>
          )}
        </div>
      )}
      {!carregando && ctx && !ctx.raioX && !editorial && (
        <p>O orçamento ficará disponível após o Raio-X.</p>
      )}
      {!carregando && editorial && !registros.length && (
        <p>Nenhuma solicitação de orçamento comercial nesta obra.</p>
      )}
      {registros.map((r) => {
        const est = readJson<Plano>(r.estimativa),
          proposta = readJson<Proposta>(r.proposta)
        return (
          <article key={r.id} className="space-y-3 border-t-2 border-dashed border-[#141414] pt-3">
            <h3 className="font-extrabold">
              {rotulos[r.estado] || r.estado} · revisão {r.revisao}
            </h3>
            {est && <Estimativa plano={est} />}
            {proposta && (
              <div className="space-y-2 rounded-md border-2 border-[#141414] bg-white p-3">
                <p className="font-extrabold">Proposta validada pelo editor</p>
                {proposta.itens.map((s) => (
                  <div key={s.codigo} className="flex flex-wrap justify-between gap-2 text-sm">
                    <span>
                      {s.nome} · {s.quantidade} {s.unidade} · {s.prazo} dias úteis
                    </span>
                    <strong>{moeda(s.valor)}</strong>
                  </div>
                ))}
                {!!proposta.abatimento && <p>Desconto do parecer: −{moeda(proposta.abatimento)}</p>}
                <p className="border-t-2 border-[#141414] pt-2 font-extrabold">
                  Total: {moeda(proposta.total)}
                </p>
                {proposta.observacao && (
                  <p className="whitespace-pre-wrap text-sm">{proposta.observacao}</p>
                )}
              </div>
            )}
            {r.comentario && (
              <p className="whitespace-pre-wrap text-sm">Comentário do autor: {r.comentario}</p>
            )}
            {editorial && est && ['solicitado', 'ajustes', 'validado'].includes(r.estado) && (
              <Validacao
                key={r.id + '-' + r.revisao}
                registro={r}
                plano={est}
                ocupado={ocupado}
                executar={executar}
              />
            )}
            {!editorial && r.estado === 'validado' && proposta && (
              <Responder
                key={r.id + '-' + r.revisao}
                registro={r}
                proposta={proposta}
                ocupado={ocupado}
                executar={executar}
              />
            )}
            {!editorial && r.estado === 'solicitado' && (
              <p>A equipe recebeu sua solicitação. A proposta aparecerá aqui após a validação.</p>
            )}
          </article>
        )
      })}
      <button
        type="button"
        className={secundario}
        disabled={ocupado}
        onClick={() => void carregar()}
      >
        Atualizar propostas
      </button>
    </section>
  )
}
