/* Área do editor: ficha de uma obra (etapas, entregas, recados, orçamento, Raio-X e manuscrito) */
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import OrcamentoComercial from '@/components/OrcamentoComercial'
import pb from '@/lib/pocketbase/client'
import ApoAudio from '@/components/ApoAudio'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { Fita, Seta } from '@/components/pop'
import BotoesArquivo from '@/components/BotoesArquivo'
import BotoesRaioX from '@/components/BotoesRaioX'
import LeituraNota from '@/components/LeituraNota'
import PedidosObra from '@/components/PedidosObra'
import { SemAcesso } from '@/pages/Editor'
import {
  ETAPAS,
  STATUS_ENTREGA,
  dataBR,
  ehEditor,
  situacaoEtapa,
  type Entrega,
  type ObraEditorial,
  type Recado,
} from '@/lib/editorial'

interface ArquivoObra {
  id: string
  collectionId: string
  collectionName: string
  tipo?: string
  arquivo?: string
  created: string
}
interface PedidoObra {
  id: string
  estado?: string
  preco_centavos?: number
  prazo_dias_uteis?: number
  expand?: { servico?: { nome?: string; titulo?: string } }
}

interface ResultadoRaioX {
  resumo?: string
  nota?: number | string
  pontos_fortes?: string[]
  ajustes?: string[]
  antes_depois?: { antes?: string; depois?: string; motivo?: string }
  proximo_passo?: string
}
interface RaioXRegistro {
  id: string
  created: string
  origem?: string
  modelo?: string
  caracteres_analisados?: number
  faixa_prontidao?: string
  faixa_preco_min?: number
  faixa_preco_max?: number
  faixa_prazo_min_dias?: number
  faixa_prazo_max_dias?: number
  resultado?: ResultadoRaioX
}

const cartao = 'rounded-[4px_32px_4px_32px] border-[3px] border-[#141414] bg-white p-5 sm:p-6'
const campo =
  'w-full rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-white px-3 py-2.5 text-base outline-none focus:shadow-[4px_4px_0_#1E9BD7]'
const botao =
  'botao-pop inline-flex min-h-[52px] items-center gap-3 rounded-[6px_26px_6px_26px] border-[3px] border-[#141414] bg-[#FFC727] px-5 text-[17px] font-extrabold shadow-[5px_5px_0_#141414] disabled:opacity-60'
const reais = (c?: number) =>
  typeof c === 'number'
    ? (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : '—'

export default function EditorObra() {
  const { id = '' } = useParams()
  const pode = ehEditor()
  const [obra, setObra] = useState<ObraEditorial | null>(null)
  const [entregas, setEntregas] = useState<Entrega[]>([])
  const [recados, setRecados] = useState<Recado[]>([])
  const [arquivos, setArquivos] = useState<ArquivoObra[]>([])
  const [pedidos, setPedidos] = useState<PedidoObra[]>([])
  const [raioX, setRaioX] = useState<RaioXRegistro | null>(null)
  const [raioXErro, setRaioXErro] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [salvando, setSalvando] = useState(false)
  // edição das etapas
  const [contratadas, setContratadas] = useState<string[]>([])
  const [prazos, setPrazos] = useState<Record<string, string>>({})
  // nova entrega e novo recado
  const [titulo, setTitulo] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [aprovar, setAprovar] = useState(true)
  const [texto, setTexto] = useState('')

  const carregar = useCallback(async () => {
    try {
      const o = await pb.collection('obras').getOne<ObraEditorial>(id, { expand: 'autor_id' })
      setObra(o)
      setContratadas(
        Array.isArray(o.etapas_contratadas) && o.etapas_contratadas.length
          ? o.etapas_contratadas
          : ETAPAS.map((e) => e.codigo),
      )
      setPrazos(o.prazos_etapas ?? {})
      const f = pb.filter('obra = {:id}', { id })
      const [e, r, a, p, rx] = await Promise.all([
        pb
          .collection('entregas')
          .getFullList<Entrega>({ filter: f, sort: '-created' })
          .catch(() => []),
        pb
          .collection('recados')
          .getFullList<Recado>({ filter: f, sort: '-created', expand: 'autor_recado' })
          .catch(() => []),
        pb
          .collection('arquivos')
          .getFullList<ArquivoObra>({ filter: f, sort: '-created' })
          .catch(() => []),
        pb
          .collection('pedidos')
          .getFullList<PedidoObra>({ filter: f, expand: 'servico' })
          .catch(() => []),
        pb
          .collection('raio_x')
          .getList<RaioXRegistro>(1, 1, { filter: f, sort: '-created' })
          .catch(() => 'erro' as const),
      ])
      setEntregas(e)
      setRecados(r)
      setArquivos(a)
      setPedidos(p)
      if (rx === 'erro') {
        setRaioXErro(true)
        setRaioX(null)
      } else {
        setRaioXErro(false)
        setRaioX(rx.items[0] ?? null)
      }
    } catch (err) {
      setErro(getErrorMessage(err))
    }
  }, [id])

  useEffect(() => {
    if (pode) carregar()
  }, [pode, carregar])

  if (!pode) return <SemAcesso />
  if (!obra) {
    return <p className="mx-auto max-w-6xl px-4 py-12 font-pop text-lg">{erro || 'Carregando…'}</p>
  }

  async function salvarObra(dados: Partial<ObraEditorial>, msg: string) {
    setErro('')
    setAviso('')
    setSalvando(true)
    try {
      const o = await pb
        .collection('obras')
        .update<ObraEditorial>(id, dados, { expand: 'autor_id' })
      setObra(o)
      setAviso(msg)
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setSalvando(false)
    }
  }

  async function enviarEntrega(e: FormEvent) {
    e.preventDefault()
    if (!arquivo) return setErro('Escolha o arquivo da entrega.')
    setErro('')
    setSalvando(true)
    try {
      const dados = new FormData()
      dados.append('obra', id)
      dados.append('titulo', titulo.trim())
      dados.append('arquivo', arquivo)
      dados.append('precisa_aprovacao', String(aprovar))
      dados.append('status', aprovar ? 'aguardando_autor' : 'enviada')
      await pb.collection('entregas').create(dados)
      setTitulo('')
      setArquivo(null)
      setAviso('Entrega enviada. O autor recebe um aviso por e-mail.')
      await carregar()
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setSalvando(false)
    }
  }

  async function publicarRecado(e: FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return
    setErro('')
    setSalvando(true)
    try {
      await pb
        .collection('recados')
        .create({ obra: id, texto: texto.trim(), autor_recado: pb.authStore.record?.id })
      setTexto('')
      setAviso('Recado publicado.')
      await carregar()
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setSalvando(false)
    }
  }

  const autor = obra.expand?.autor_id
  const manuscrito = arquivos.find((a) => a.tipo === 'manuscrito') ?? arquivos[0]
  const resultado = raioX?.resultado
  const nota = resultado?.nota !== undefined ? String(resultado.nota) : ''

  return (
    <section className="mx-auto max-w-6xl px-4 py-8 font-pop text-[#141414] sm:px-6">
      <Link
        to="/editor"
        className="inline-flex min-h-[44px] items-center gap-2 text-base font-bold"
      >
        <span className="rotate-180">
          <Seta />
        </span>
        Voltar às obras
      </Link>
      <div className="mt-3">
        <Fita>{`${obra.genero || 'Obra'} · enviada em ${dataBR(obra.created)}`}</Fita>
        <h1 className="mt-3 text-[38px] font-extrabold leading-[1.05] [font-stretch:82%] sm:text-5xl">
          {obra.titulo}
        </h1>
        <p className="mt-2 text-[17px] text-muted-foreground">
          {autor?.name || 'Autor'}
          {autor?.email && (
            <>
              {' · '}
              <a
                href={`mailto:${autor.email}`}
                className="underline decoration-[#EC3D8A] decoration-2 underline-offset-4"
              >
                {autor.email}
              </a>
            </>
          )}
        </p>
      </div>

      {erro && (
        <p
          role="alert"
          className="mt-6 rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#FFE3D9] px-4 py-3 font-semibold shadow-[4px_4px_0_#E2491F]"
        >
          {erro}
        </p>
      )}
      {aviso && (
        <p
          role="status"
          className="mt-6 rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#9FDDB9] px-4 py-3 font-semibold"
        >
          {aviso}
        </p>
      )}

      <div className="mt-8">
        <ApoAudio key={id} obraId={id} editorial />
      </div>

      {/* Etapas */}
      <section aria-labelledby="t-etapas" className={`mt-8 ${cartao} shadow-[6px_6px_0_#1E9BD7]`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="t-etapas" className="text-[26px] font-extrabold">
            Etapas contratadas
          </h2>
          <p className="text-[15px] text-muted-foreground">
            Toque numa lombada para torná-la a etapa atual. O autor vê na hora.
          </p>
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-2">
          {ETAPAS.filter((e) => contratadas.includes(e.codigo)).map((e, k) => {
            const st = situacaoEtapa(obra, e.codigo)
            return (
              <button
                key={e.codigo}
                type="button"
                disabled={salvando}
                aria-pressed={st === 'atual'}
                onClick={() => salvarObra({ estado: e.codigo }, `Etapa atual: ${e.nome}.`)}
                className="lombada flex w-[150px] flex-col justify-end gap-1 rounded-t-[5px] border-[3px] border-b-0 border-[#141414] p-2.5 text-left"
                style={{
                  height: `${124 + ((k * 23) % 56)}px`,
                  background:
                    st === 'feita'
                      ? '#1FA463'
                      : st === 'atual'
                        ? 'repeating-linear-gradient(90deg,#FFC727 0 6px,#FFE08A 6px 12px)'
                        : 'repeating-linear-gradient(45deg,#FFF6E5 0 6px,#F2E6CC 6px 12px)',
                }}
              >
                <span className="border-2 border-[#141414] bg-[#FFF6E5] px-1.5 py-1 text-[15px] font-extrabold leading-tight">
                  {e.nome}
                </span>
                <span className="border-2 border-[#141414] bg-[#FFF6E5] px-1.5 py-0.5 text-xs font-bold">
                  {st === 'feita'
                    ? 'feita'
                    : prazos[e.codigo]
                      ? `até ${dataBR(prazos[e.codigo] + 'T12:00:00')}`
                      : 'sem prazo'}
                </span>
              </button>
            )
          })}
        </div>
        <div className="h-3 rounded-[3px] bg-[#141414]" />
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={salvando}
            onClick={() => salvarObra({ estado: 'concluida' }, 'Obra marcada como concluída.')}
            className="min-h-[44px] rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#FFF6E5] px-4 text-[15px] font-bold"
          >
            Marcar a obra como concluída
          </button>
        </div>
        <details className="mt-5">
          <summary className="min-h-[44px] cursor-pointer text-base font-bold underline decoration-[#EC3D8A] decoration-[3px] underline-offset-[6px]">
            Editar etapas contratadas e prazos
          </summary>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {ETAPAS.map((e) => (
              <div
                key={e.codigo}
                className="flex flex-wrap items-center gap-3 rounded-[4px_14px_4px_14px] border-2 border-[#141414] bg-[#FFF6E5] p-3"
              >
                <label className="flex flex-1 items-center gap-2 text-base font-bold">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[#141414]"
                    checked={contratadas.includes(e.codigo)}
                    onChange={(ev) =>
                      setContratadas((c) =>
                        ev.target.checked ? [...c, e.codigo] : c.filter((x) => x !== e.codigo),
                      )
                    }
                  />
                  {e.nome}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  Prazo
                  <input
                    type="date"
                    className="rounded-[4px_10px_4px_10px] border-2 border-[#141414] bg-white px-2 py-1.5"
                    value={prazos[e.codigo] ?? ''}
                    onChange={(ev) => setPrazos((p) => ({ ...p, [e.codigo]: ev.target.value }))}
                  />
                </label>
              </div>
            ))}
          </div>
          <button
            type="button"
            disabled={salvando}
            onClick={() =>
              salvarObra(
                {
                  etapas_contratadas: ETAPAS.map((e) => e.codigo).filter((c) =>
                    contratadas.includes(c),
                  ),
                  prazos_etapas: prazos,
                },
                'Etapas e prazos salvos.',
              )
            }
            className={`mt-4 ${botao}`}
          >
            Salvar etapas e prazos
            <Seta />
          </button>
        </details>
      </section>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.45fr_1fr]">
        <div className="space-y-8">
          {/* Entregas */}
          <section aria-labelledby="t-entregas" className={`${cartao} shadow-[6px_6px_0_#EC3D8A]`}>
            <h2 id="t-entregas" className="text-[26px] font-extrabold">
              Entregas ao autor
            </h2>
            <form
              onSubmit={enviarEntrega}
              className="mt-4 space-y-3 rounded-[4px_20px_4px_20px] border-[3px] border-dashed border-[#141414] bg-[#FFF6E5] p-4"
            >
              <label className="block">
                <span className="mb-1 block text-[15px] font-bold">Nome da entrega</span>
                <input
                  className={campo}
                  required
                  placeholder="Ex.: Capa, prova 1"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[15px] font-bold">
                  Arquivo (PDF, Word ou imagem, até 25 MB)
                </span>
                <input
                  className={campo}
                  type="file"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={(e) => setArquivo(e.target.files?.[0] ?? null)}
                />
              </label>
              <label className="flex items-center gap-3 text-base font-bold">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#141414]"
                  checked={aprovar}
                  onChange={(e) => setAprovar(e.target.checked)}
                />
                O autor precisa aprovar
              </label>
              <button disabled={salvando} className={botao}>
                Enviar ao autor
                <Seta />
              </button>
            </form>
            <ul className="mt-4">
              {entregas.length === 0 && (
                <li className="py-2 text-muted-foreground">Nenhuma entrega ainda.</li>
              )}
              {entregas.map((e) => {
                const st = STATUS_ENTREGA[e.status ?? 'enviada']
                return (
                  <li
                    key={e.id}
                    className="grid gap-2 border-t-2 border-dashed border-[#141414]/30 py-3 sm:grid-cols-[1fr_auto]"
                  >
                    <div className="min-w-0">
                      <p className="text-[17px] font-extrabold">{e.titulo}</p>
                      <BotoesArquivo
                        registro={e}
                        nome={e.arquivo}
                        titulo={e.titulo}
                        className="mt-1.5"
                      />
                      <p className="text-[13px] text-muted-foreground">
                        enviada em {dataBR(e.created)}
                        {e.respondida_em ? ` · respondida em ${dataBR(e.respondida_em)}` : ''}
                      </p>
                      {e.comentario_autor && (
                        <p className="mt-2 rounded-[4px_14px_4px_14px] border-2 border-[#141414] bg-[#F9C6DD] px-3 py-2 text-[15px]">
                          “{e.comentario_autor}”
                        </p>
                      )}
                      {e.anexo_autor && (
                        <div className="mt-2">
                          <p className="text-sm font-bold">Anexo do autor</p>
                          <BotoesArquivo
                            registro={e}
                            nome={e.anexo_autor}
                            campo="anexo_autor"
                            titulo={`Anexo do autor: ${e.titulo}`}
                            className="mt-1"
                          />
                        </div>
                      )}
                    </div>
                    <span
                      className="self-start whitespace-nowrap rounded-[4px_12px_4px_12px] border-2 border-[#141414] px-2.5 py-0.5 text-[13px] font-extrabold"
                      style={{ background: st.cor }}
                    >
                      {st.rotulo}
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>

          {/* Recados */}
          <section aria-labelledby="t-recados" className={`${cartao} shadow-[6px_6px_0_#FFC727]`}>
            <h2 id="t-recados" className="text-[26px] font-extrabold">
              Recados para o autor
            </h2>
            <form onSubmit={publicarRecado} className="mt-4">
              <label className="block">
                <span className="mb-1 block text-[15px] font-bold">Novo recado</span>
                <textarea
                  rows={3}
                  maxLength={2000}
                  className={campo}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                />
              </label>
              <button disabled={salvando || !texto.trim()} className={`mt-3 ${botao}`}>
                Publicar recado
                <Seta />
              </button>
            </form>
            <ul className="mt-4 space-y-2.5">
              {recados.map((r) => (
                <li
                  key={r.id}
                  className="rounded-[4px_14px_4px_14px] border-2 border-[#141414] bg-[#FFF6E5] px-3 py-2"
                >
                  <p className="text-[13px] font-bold text-muted-foreground">
                    {r.expand?.autor_recado?.name || 'Equipe'} · {dataBR(r.created)}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-base">{r.texto}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-8">
          {/* Orçamento */}
          <section
            aria-labelledby="t-orc"
            className="rounded-[4px_32px_4px_32px] border-[3px] border-[#141414] bg-[#FFE08A] p-5 shadow-[6px_6px_0_#141414] sm:p-6"
          >
            <h2 id="t-orc" className="text-[26px] font-extrabold">
              Orçamento
            </h2>
            <OrcamentoComercial key={id} obraId={id} editorial onMudou={carregar} />
            <PedidosObra
              obraId={id}
              pedidos={pedidos}
              onMudou={carregar}
              onAviso={(m) => {
                setErro('')
                setAviso(m)
              }}
              onErro={(m) => {
                setAviso('')
                setErro(m)
              }}
            />
            <p className="mt-2 text-sm">Cobrança por fora do app.</p>
          </section>

          {/* Raio-X e manuscrito */}
          <section aria-labelledby="t-rx" className={`${cartao} shadow-[6px_6px_0_#1FA463]`}>
            <h2 id="t-rx" className="text-[26px] font-extrabold">
              Raio-X
            </h2>
            <div className="mt-3 space-y-5">
              <div>
                {nota && resultado ? (
                  <>
                    <p className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#FFC727] px-4 py-1.5 font-bold shadow-[3px_3px_0_#141414]">
                      Nota de prontidão <strong className="text-2xl">{nota}</strong>
                      <span>/10</span>
                      <LeituraNota nota={nota} />
                    </p>
                    <BotoesRaioX titulo={obra.titulo} resultado={resultado} className="mt-3" />
                    {raioX && (
                      <p className="mt-3 text-[13px] leading-snug text-muted-foreground">
                        Gerado em {dataBR(raioX.created)}
                        {raioX.origem === 'simulado'
                          ? ' · análise simulada (não feita pela IA)'
                          : raioX.modelo
                            ? ` · modelo ${raioX.modelo}`
                            : ''}
                        {raioX.caracteres_analisados
                          ? ` · ${raioX.caracteres_analisados.toLocaleString('pt-BR')} caracteres analisados`
                          : ''}
                      </p>
                    )}
                    {raioX && !!(raioX.faixa_preco_max || raioX.faixa_prazo_max_dias) && (
                      <p className="mt-2 text-[14px] leading-snug">
                        <strong>Estimativa do parecer editorial:</strong>
                        {raioX.faixa_preco_max
                          ? ` ${reais(raioX.faixa_preco_min)} a ${reais(raioX.faixa_preco_max)}`
                          : ''}
                        {raioX.faixa_prazo_max_dias
                          ? ` · prazo de ${raioX.faixa_prazo_min_dias} a ${raioX.faixa_prazo_max_dias} dias úteis`
                          : ''}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-1 text-[15px] text-muted-foreground">
                    {raioXErro
                      ? 'Não foi possível carregar o Raio-X desta obra.'
                      : 'Esta obra ainda não tem Raio-X.'}
                  </p>
                )}
              </div>
              <div>
                <h2 className="text-[26px] font-extrabold">Manuscrito</h2>
                {manuscrito?.arquivo ? (
                  <BotoesArquivo
                    registro={manuscrito}
                    nome={manuscrito.arquivo}
                    titulo="Manuscrito"
                    className="mt-3"
                  />
                ) : (
                  <p className="mt-3 text-muted-foreground">Manuscrito não encontrado.</p>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </section>
  )
}
