/* Área do editor: painel com todas as obras, contadores e filtro por etapa */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { Destaque, Fita, Seta, CORES } from '@/components/pop'
import {
  ETAPAS,
  dataBR,
  ehEditor,
  nomeEtapa,
  situacaoEtapa,
  type Entrega,
  type ObraEditorial,
} from '@/lib/editorial'

const sombras = ['#1E9BD7', '#EC3D8A', '#1FA463', '#FFC727']

export function SemAcesso() {
  return (
    <section className="mx-auto max-w-xl px-5 py-16 font-pop text-[#141414]">
      <Fita>Área do editor</Fita>
      <h1 className="mt-4 text-[36px] font-extrabold leading-tight [font-stretch:82%]">
        Esta área é só da equipe editorial
      </h1>
      <p className="mt-3 text-[17px] text-muted-foreground">
        Entre com a sua conta de editor na Minha área e volte aqui.
      </p>
      <Link
        to="/minha-area"
        className="mt-6 inline-flex min-h-[44px] items-center gap-2 text-base font-bold underline decoration-[#EC3D8A] decoration-[3px] underline-offset-[6px]"
      >
        Ir para a Minha área
        <Seta />
      </Link>
    </section>
  )
}

export default function Editor() {
  const [obras, setObras] = useState<ObraEditorial[]>([])
  const [entregas, setEntregas] = useState<Entrega[]>([])
  const [orcamentos, setOrcamentos] = useState<{ obra: string; estado: string }[]>([])
  const [filtro, setFiltro] = useState('todas')
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const pode = ehEditor()

  useEffect(() => {
    if (!pode) return
    ;(async () => {
      try {
        const [o, e, q] = await Promise.all([
          pb
            .collection('obras')
            .getFullList<ObraEditorial>({ sort: '-updated', expand: 'autor_id' }),
          pb
            .collection('entregas')
            .getFullList<Entrega>({
              filter: "status = 'ajustes_pedidos' || status = 'aguardando_autor'",
            })
            .catch(() => [] as Entrega[]),
          pb
            .collection('apo_orcamentos')
            .getFullList<{ obra: string; estado: string }>({
              filter: "estado = 'solicitado' || estado = 'ajustes'",
            }),
        ])
        setObras(o)
        setEntregas(e)
        setOrcamentos(q)
      } catch (err) {
        setErro(getErrorMessage(err))
      } finally {
        setCarregando(false)
      }
    })()
  }, [pode])

  if (!pode) return <SemAcesso />

  const nome = String(pb.authStore.record?.name ?? '').split(' ')[0]
  const ajustes = new Set(entregas.filter((e) => e.status === 'ajustes_pedidos').map((e) => e.obra))
  const aguardando = new Set(
    entregas.filter((e) => e.status === 'aguardando_autor').map((e) => e.obra),
  )
  const contadores = [
    {
      n: obras.filter((o) => o.estado === 'raio_x').length,
      rotulo: 'Raio-X recebidos',
      cor: '#FFC727',
    },
    { n: ajustes.size, rotulo: 'Autor pediu ajustes', cor: '#F9C6DD' },
    { n: aguardando.size, rotulo: 'Esperando o autor', cor: '#8FD0F0' },
    {
      n: obras.filter((o) =>
        ['preparacao', 'projeto_grafico', 'producao', 'posicionamento'].includes(o.estado ?? ''),
      ).length,
      rotulo: 'Em produção',
      cor: '#9FDDB9',
    },
  ]
  const orcPendentes = new Set(orcamentos.map((q) => q.obra))
  const precisam = obras.filter(
    (o) => o.estado === 'raio_x' || ajustes.has(o.id) || orcPendentes.has(o.id),
  ).length
  const filtros = [
    ['todas', 'Todas'],
    ['orcamentos', 'Orçamentos pendentes (' + orcPendentes.size + ')'],
    ...ETAPAS.map((e) => [e.codigo, e.nome]),
    ['concluida', 'Concluídas'],
  ]
  const visiveis = obras.filter(
    (o) =>
      filtro === 'todas' ||
      (filtro === 'orcamentos' ? orcPendentes.has(o.id) : o.estado === filtro),
  )

  const situacao = (o: ObraEditorial) =>
    orcPendentes.has(o.id)
      ? { t: 'Orçamento para validar', c: '#FFC727' }
      : ajustes.has(o.id)
        ? { t: 'Autor pediu ajustes', c: '#F9C6DD' }
        : aguardando.has(o.id)
          ? { t: 'Esperando o autor', c: '#8FD0F0' }
          : o.estado === 'raio_x'
            ? { t: 'Raio-X para ler', c: '#FFC727' }
            : { t: 'Em dia', c: '#9FDDB9' }

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 font-pop text-[#141414] sm:px-6">
      <Fita>Área do editor</Fita>
      <h1 className="mt-4 text-[36px] font-extrabold leading-[1.1] [font-stretch:82%] sm:text-[44px]">
        {nome ? `Olá, ${nome}. ` : ''}
        <Destaque cor={CORES.rosa} giro={-2}>
          {precisam} {precisam === 1 ? 'obra precisa' : 'obras precisam'}
        </Destaque>{' '}
        de você
      </h1>

      {erro && (
        <p
          role="alert"
          className="mt-6 rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] bg-[#FFE3D9] px-4 py-3 font-semibold shadow-[4px_4px_0_#E2491F]"
        >
          {erro}
        </p>
      )}

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {contadores.map((c) => (
          <div
            key={c.rotulo}
            className="rounded-[4px_24px_4px_24px] border-[3px] border-[#141414] p-4 shadow-[5px_5px_0_#141414]"
            style={{ background: c.cor }}
          >
            <p className="text-[38px] font-extrabold leading-none">{carregando ? '–' : c.n}</p>
            <p className="mt-1.5 text-[15px] font-bold leading-tight">{c.rotulo}</p>
          </div>
        ))}
      </div>

      <div role="group" aria-label="Filtrar por etapa" className="mt-8 flex flex-wrap gap-2.5">
        {filtros.map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filtro === id}
            onClick={() => setFiltro(id)}
            className={`min-h-[44px] rounded-[4px_16px_4px_16px] border-[3px] border-[#141414] px-4 text-[15px] font-bold ${
              filtro === id ? 'bg-[#141414] text-[#FFC727]' : 'bg-[#FFF6E5] hover:bg-[#FFE08A]'
            }`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {carregando && <p className="mt-8 text-lg">Carregando…</p>}
      {!carregando && visiveis.length === 0 && (
        <p className="mt-8 text-lg text-muted-foreground">Nenhuma obra nesta etapa.</p>
      )}

      <ul className="mt-6 space-y-4">
        {visiveis.map((o, i) => {
          const s = situacao(o)
          return (
            <li key={o.id}>
              <Link
                to={`/editor/obra/${o.id}`}
                className="botao-pop grid gap-4 rounded-[4px_4px_28px_4px] border-[3px] border-[#141414] bg-white px-5 py-4 md:grid-cols-[2.2fr_2fr_1.4fr_auto] md:items-center"
                style={{ boxShadow: `5px 5px 0 ${sombras[i % sombras.length]}` }}
              >
                <div className="min-w-0">
                  <p className="text-[21px] font-extrabold leading-tight">{o.titulo}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {o.expand?.autor_id?.name || 'Autor'}
                    {o.genero ? ` · ${o.genero}` : ''}
                  </p>
                </div>
                <div>
                  <div aria-hidden="true" className="flex h-[30px] items-end gap-[3px]">
                    {ETAPAS.map((e, k) => {
                      const st = situacaoEtapa(o, e.codigo)
                      return (
                        <span
                          key={e.codigo}
                          className="w-[18px] rounded-t-[3px] border-2 border-b-0 border-[#141414]"
                          style={{
                            height: `${20 + ((k * 7) % 12)}px`,
                            background:
                              st === 'feita' ? '#1FA463' : st === 'atual' ? '#FFC727' : '#FFF6E5',
                          }}
                        />
                      )
                    })}
                  </div>
                  <div className="h-1 w-[126px] bg-[#141414]" />
                  <p className="mt-1.5 text-sm font-bold">{nomeEtapa(o.estado)}</p>
                </div>
                <div>
                  <span
                    className="inline-block rounded-[4px_12px_4px_12px] border-2 border-[#141414] px-2.5 py-0.5 text-[13px] font-extrabold"
                    style={{ background: s.c }}
                  >
                    {s.t}
                  </span>
                  <p className="mt-1 text-[13px] text-muted-foreground">
                    atualizada em {dataBR(o.updated)}
                  </p>
                </div>
                <span className="flex items-center gap-2 text-base font-extrabold">
                  Abrir
                  <Seta />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
