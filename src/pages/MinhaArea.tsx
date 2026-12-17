import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import FalarComEditor from '@/components/FalarComEditor'
import LeituraNota from '@/components/LeituraNota'
import { BotaoBaixarRaioX } from '@/components/BotoesRaioX'
import { CORES, Destaque, Fita, Seta } from '@/components/pop'

interface Obra {
  id: string
  titulo: string
  genero?: string
  estado?: string
  created: string
}

interface Resultado {
  resumo?: string
  nota?: number | string
  pontos_fortes?: string[]
  ajustes?: string[]
  proximo_passo?: string
  antes_depois?: { antes?: string; depois?: string; motivo?: string }
}

interface RaioXRegistro {
  id: string
  obra: string
  created: string
  resultado?: Resultado
}

interface Pedido {
  id: string
  obra: string
  estado?: string
  created: string
}

const ESTADOS: Record<string, string> = {
  rascunho: 'Rascunho',
  questionario: 'Manuscrito enviado',
  raio_x: 'Raio-X pronto',
  parecer: 'Parecer',
  preparacao: 'Preparação do texto',
  projeto_grafico: 'Projeto gráfico',
  producao: 'Produção',
  posicionamento: 'Publicação e lançamento',
  concluida: 'Concluída',
}

const ESTADOS_PEDIDO: Record<string, string> = {
  orcado: 'Orçado',
  aprovado: 'Aprovado',
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
}

const data = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')

function RaioXBloco({ rx, titulo }: { rx: RaioXRegistro; titulo: string }) {
  const r = rx.resultado ?? {}
  return (
    <div className="mt-3 space-y-4 rounded-[4px_24px_4px_24px] border-[3px] border-[#141414] bg-[#FFF6E5] p-4">
      <p className="font-pop text-xs font-semibold uppercase tracking-wider text-terracota">
        Raio-X de {data(rx.created)} · análise prévia
      </p>
      {r.nota !== undefined && (
        <p className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[4px_18px_4px_18px] border-[3px] border-[#141414] bg-[#FFC727] px-4 py-2 font-pop text-base font-bold shadow-[4px_4px_0_#141414]">
          Nota de prontidão: <strong className="text-3xl font-extrabold">{String(r.nota)}</strong>
          <span className="text-base font-bold">/10</span>
          <LeituraNota nota={r.nota} />
        </p>
      )}
      {r.resumo && <p className="text-lg leading-relaxed">{r.resumo}</p>}
      {!!r.pontos_fortes?.length && (
        <div>
          <h4 className="font-pop text-lg font-extrabold">Pontos fortes</h4>
          <ul className="mt-1 list-disc pl-5 text-[17px] leading-relaxed">
            {r.pontos_fortes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {!!r.ajustes?.length && (
        <div>
          <h4 className="font-pop text-lg font-extrabold">Ajustes sugeridos</h4>
          <ul className="mt-1 list-disc pl-5 text-[17px] leading-relaxed">
            {r.ajustes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {r.antes_depois?.antes && r.antes_depois?.depois && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-[4px_20px_4px_20px] border-[3px] border-[#141414] bg-white p-3">
            <p className="font-pop text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Antes
            </p>
            <p className="mt-1 text-[17px] leading-relaxed">{r.antes_depois.antes}</p>
          </div>
          <div className="rounded-[4px_20px_4px_20px] border-[3px] border-[#141414] bg-[#FFE08A] p-3 shadow-[4px_4px_0_#141414]">
            <p className="font-pop text-xs font-semibold uppercase tracking-wider text-terracota">
              Depois
            </p>
            <p className="mt-1 text-[17px] leading-relaxed">{r.antes_depois.depois}</p>
          </div>
          {r.antes_depois.motivo && (
            <p className="text-[15px] text-muted-foreground md:col-span-2">
              {r.antes_depois.motivo}
            </p>
          )}
        </div>
      )}
      {r.proximo_passo && (
        <p className="text-[17px] leading-relaxed">
          <strong>E agora? </strong>
          {r.proximo_passo}
        </p>
      )}
      <BotaoBaixarRaioX titulo={titulo} resultado={r} />
    </div>
  )
}

export default function MinhaArea() {
  const [logado, setLogado] = useState(pb.authStore.isValid)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [entrando, setEntrando] = useState(false)

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    setEntrando(true)
    try {
      await pb.collection('users').authWithPassword(email.trim(), senha)
      setCarregando(true)
      setLogado(true)
    } catch {
      setErro('E-mail ou senha incorretos. Confira e tente de novo.')
    } finally {
      setEntrando(false)
    }
  }
  const [obras, setObras] = useState<Obra[]>([])
  const [raios, setRaios] = useState<RaioXRegistro[]>([])
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [aberto, setAberto] = useState<string>('')
  const [carregando, setCarregando] = useState(logado)
  const [erro, setErro] = useState('')

  useEffect(() => {
    if (!logado) return
    void (async () => {
      try {
        const [o, r, p] = await Promise.all([
          pb.collection('obras').getFullList<Obra>({ sort: '-created' }),
          pb.collection('raio_x').getFullList<RaioXRegistro>({ sort: '-created' }),
          pb.collection('pedidos').getFullList<Pedido>({ sort: '-created' }),
        ])
        setObras(o)
        setRaios(r)
        setPedidos(p)
      } catch (err) {
        setErro(getErrorMessage(err))
      } finally {
        setCarregando(false)
      }
    })()
  }, [logado])

  function sair() {
    pb.authStore.clear()
    window.location.href = '/'
  }

  if (!logado) {
    return (
      <section className="bg-background py-12 font-pop text-[#141414]">
        <div className="mx-auto max-w-xl px-5">
          <Fita>Minha área</Fita>
          <h1 className="mt-4 font-pop text-[38px] font-extrabold leading-[1.12] text-[#141414] [font-stretch:82%] md:text-5xl">
            Entre na sua{' '}
            <Destaque cor={CORES.amarelo} giro={-2}>
              conta
            </Destaque>
          </h1>
          <p className="mt-4 text-[17px] leading-relaxed text-muted-foreground">
            Veja as suas obras, os seus Raio-X e o andamento dos pedidos.
          </p>
          {erro && (
            <p
              role="alert"
              className="mt-6 rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#FFE3D9] px-4 py-3 text-[15px] font-semibold shadow-[4px_4px_0_#E2491F]"
            >
              {erro}
            </p>
          )}
          <form
            onSubmit={entrar}
            className="mt-8 space-y-5 rounded-[4px_32px_4px_32px] border-[3px] border-[#141414] bg-white p-6 shadow-[6px_6px_0_#1E9BD7]"
          >
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-bold">E-mail</span>
              <input
                className="w-full rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-white px-3 py-3 text-[17px] text-[#141414] outline-none transition-shadow focus:shadow-[4px_4px_0_#1E9BD7]"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-bold">Senha</span>
              <input
                className="w-full rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-white px-3 py-3 text-[17px] text-[#141414] outline-none transition-shadow focus:shadow-[4px_4px_0_#1E9BD7]"
                type="password"
                required
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
              />
            </label>
            <button
              disabled={entrando}
              className="botao-pop inline-flex min-h-[56px] items-center gap-3 rounded-[6px_28px_6px_28px] border-[3px] border-[#141414] bg-[#FFC727] px-6 font-pop text-lg font-extrabold text-[#141414] shadow-[6px_6px_0_#141414] disabled:opacity-60"
            >
              {entrando ? 'Entrando…' : 'Entrar'}
              <Seta />
            </button>
          </form>
          <div className="mt-8 rounded-[4px_24px_4px_24px] border-[3px] border-[#141414] bg-[#FFE08A] p-5 shadow-[5px_5px_0_#EC3D8A]">
            <p className="text-lg font-extrabold">Ainda não tem conta?</p>
            <p className="mt-1 text-base leading-relaxed">
              A conta é criada junto com o seu primeiro Raio-X gratuito.
            </p>
            <Link
              to="/raio-x"
              className="mt-3 inline-flex min-h-[44px] items-center gap-2 text-base font-bold text-[#141414] underline decoration-[#EC3D8A] decoration-[3px] underline-offset-[6px]"
            >
              Fazer o Raio-X gratuito
              <Seta />
            </Link>
          </div>
        </div>
      </section>
    )
  }

  const nome = (pb.authStore.record?.name as string) || ''

  return (
    <section className="bg-background py-12 font-pop text-[#141414]">
      <div className="mx-auto max-w-3xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-pop text-xs font-semibold uppercase tracking-widest text-terracota">
              Minha área
            </p>
            <h1 className="mt-2 font-pop text-[38px] font-extrabold leading-[1.1] [font-stretch:82%] md:text-5xl">
              {nome ? `Olá, ${nome}` : 'Minhas obras'}
            </h1>
          </div>
          {['editor', 'admin'].includes(String(pb.authStore.record?.role ?? '')) && (
            <Link
              to="/editor"
              className="botao-pop inline-flex min-h-[48px] items-center gap-2 rounded-[6px_22px_6px_22px] border-[3px] border-[#141414] bg-[#141414] px-4 font-pop text-base font-extrabold text-[#FFC727]"
            >
              Área do editor
              <Seta />
            </Link>
          )}
          <button
            type="button"
            onClick={sair}
            className="inline-flex min-h-[44px] items-center font-pop text-base font-bold text-[#141414] underline decoration-[#EC3D8A] decoration-[3px] underline-offset-[6px]"
          >
            Sair
          </button>
        </div>

        {erro && (
          <p
            role="alert"
            className="mt-6 rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#FFE3D9] px-4 py-3 text-[15px] font-semibold text-[#141414] shadow-[4px_4px_0_#E2491F]"
          >
            {erro}
          </p>
        )}
        {carregando && <p className="mt-8 text-lg leading-relaxed">Carregando…</p>}

        {!carregando && obras.length === 0 && !erro && (
          <div className="mt-8 rounded-[4px_32px_4px_32px] border-[3px] border-[#141414] bg-white p-6 shadow-[6px_6px_0_#1E9BD7]">
            <p className="text-lg leading-relaxed">Você ainda não enviou nenhuma obra.</p>
            <Link
              to="/raio-x"
              className="mt-4 botao-pop inline-flex min-h-[56px] items-center gap-3 rounded-[6px_28px_6px_28px] border-[3px] border-[#141414] bg-[#FFC727] px-6 font-pop text-lg font-extrabold text-[#141414] shadow-[6px_6px_0_#141414] disabled:opacity-60"
            >
              Fazer o Raio-X gratuito
              <Seta />
            </Link>
          </div>
        )}

        <ul className="mt-8 space-y-5">
          {obras.map((o) => {
            const rxObra = raios.filter((r) => r.obra === o.id)
            const pedidosObra = pedidos.filter((p) => p.obra === o.id)
            const ultimo = rxObra[0]
            return (
              <li
                key={o.id}
                className="rounded-[4px_4px_36px_4px] border-[3px] border-[#141414] bg-white p-5 shadow-[6px_6px_0_#1E9BD7]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="font-pop text-[22px] font-extrabold leading-tight">
                      {o.titulo}
                    </h2>
                    <p className="font-pop text-xs text-muted-foreground">
                      {o.genero ? `${o.genero} · ` : ''}enviada em {data(o.created)}
                    </p>
                  </div>
                  <span className="rounded-[4px_12px_4px_12px] border-2 border-[#141414] bg-[#FFC727] px-3 py-1 text-xs font-extrabold">
                    {ESTADOS[o.estado ?? ''] ?? 'Em andamento'}
                  </span>
                </div>

                {ultimo ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setAberto(aberto === o.id ? '' : o.id)}
                      className="mt-3 inline-flex min-h-[44px] items-center font-pop text-base font-bold text-[#141414] underline decoration-[#EC3D8A] decoration-[3px] underline-offset-[6px]"
                    >
                      {aberto === o.id ? 'Ocultar o Raio-X' : 'Ver o Raio-X'}
                    </button>
                    {aberto === o.id && <RaioXBloco rx={ultimo} titulo={o.titulo} />}
                  </>
                ) : (
                  <p className="mt-3 text-base text-muted-foreground">
                    O Raio-X desta obra ainda está sendo preparado.
                  </p>
                )}

                {pedidosObra.length > 0 && (
                  <ul className="mt-3 font-pop text-[15px] text-muted-foreground">
                    {pedidosObra.map((p) => (
                      <li key={p.id}>
                        Pedido de {data(p.created)}:{' '}
                        {ESTADOS_PEDIDO[p.estado ?? ''] ?? 'Em análise'}
                      </li>
                    ))}
                  </ul>
                )}

                <Link
                  to={`/minha-area/obra/${o.id}`}
                  className="botao-pop mt-5 flex min-h-[54px] items-center justify-between gap-3 rounded-[6px_28px_6px_28px] border-[3px] border-[#141414] bg-[#FFC727] px-5 font-pop text-lg font-extrabold text-[#141414] shadow-[5px_5px_0_#141414]"
                >
                  Orçamentos e acompanhamento
                  <Seta />
                </Link>
                <FalarComEditor>
                  <button
                    type="button"
                    className="botao-pop mt-5 inline-flex min-h-[52px] items-center gap-3 rounded-[28px_6px_28px_6px] border-[3px] border-[#141414] bg-[#FFF6E5] px-5 font-pop text-base font-bold text-[#141414] shadow-[5px_5px_0_#EC3D8A]"
                  >
                    Falar com um editor
                    <Seta />
                  </button>
                </FalarComEditor>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
