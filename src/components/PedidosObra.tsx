/* Orçamento da obra na ficha do editor: lista dos serviços registrados, mudança de estado
   e registro de um novo serviço (orçado ou já aprovado pelo autor). Cobrança fica por fora do app. */
import { useState, type FormEvent } from 'react'
import pb from '@/lib/pocketbase/client'
import { getErrorMessage } from '@/lib/pocketbase/errors'

export interface PedidoLinha {
  id: string
  estado?: string
  preco_centavos?: number
  prazo_dias_uteis?: number
  expand?: { servico?: { nome?: string; titulo?: string } }
}

interface Servico {
  id: string
  camada: number
  unidade?: string
  nome: string
  preco_centavos?: number
  prazo_dias_uteis?: number
}

const ESTADOS: Record<string, string> = {
  orcado: 'Orçado',
  aprovado: 'Aprovado pelo autor',
  em_andamento: 'Em andamento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
}

const CAMADAS: Record<number, string> = {
  1: 'Parecer',
  2: 'Preparação do texto',
  3: 'Projeto gráfico',
  4: 'Produção',
  5: 'Publicação e lançamento',
}

const campo =
  'w-full rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-white px-3 py-2.5 text-base outline-none focus:shadow-[4px_4px_0_#1E9BD7]'
const botao =
  'botao-pop inline-flex min-h-[48px] items-center justify-center rounded-[6px_22px_6px_22px] border-[3px] border-[#141414] bg-[#FFC727] px-5 text-base font-extrabold shadow-[4px_4px_0_#141414] disabled:opacity-60'

const reais = (c?: number) =>
  typeof c === 'number'
    ? (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : '—'

/* "1.250,50" ou "350" -> centavos; vazio ou inválido -> null */
function centavosDe(texto: string): number | null {
  const limpo = texto
    .replace(/[^\d,.-]/g, '')
    .replace(/\./g, '')
    .replace(',', '.')
  if (!limpo) return null
  const n = Number(limpo)
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null
}

const emReais = (c?: number) =>
  typeof c === 'number' ? (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''

interface Props {
  obraId: string
  pedidos: PedidoLinha[]
  onMudou: () => Promise<void> | void
  onAviso: (msg: string) => void
  onErro: (msg: string) => void
}

export default function PedidosObra({ obraId, pedidos, onMudou, onAviso, onErro }: Props) {
  const [aberto, setAberto] = useState(false)
  const [servicos, setServicos] = useState<Servico[] | null>(null)
  const [servicoId, setServicoId] = useState('')
  const [preco, setPreco] = useState('')
  const [prazo, setPrazo] = useState('')
  const [estado, setEstado] = useState('orcado')
  const [salvando, setSalvando] = useState(false)

  async function abrir() {
    setAberto(true)
    if (servicos) return
    try {
      const lista = await pb
        .collection('servicos')
        .getFullList<Servico>({ filter: 'ativo = true', sort: 'camada,nome' })
      setServicos(lista)
    } catch (err) {
      onErro(getErrorMessage(err))
      setServicos([])
    }
  }

  function escolher(id: string) {
    setServicoId(id)
    const s = servicos?.find((x) => x.id === id)
    setPreco(
      s && ['fixo', 'obra', 'pacote'].includes(s.unidade || '') && (s.preco_centavos || 0) > 0
        ? emReais(s.preco_centavos)
        : '',
    )
    setPrazo(s?.prazo_dias_uteis ? String(s.prazo_dias_uteis) : '')
  }

  async function registrar(e: FormEvent) {
    e.preventDefault()
    const centavos = centavosDe(preco)
    if (!servicoId) return onErro('Escolha o serviço.')
    if (centavos === null || centavos <= 0)
      return onErro('Informe o valor em reais, por exemplo 350,00.')
    onErro('')
    setSalvando(true)
    try {
      await pb.collection('pedidos').create({
        obra: obraId,
        servico: servicoId,
        estado,
        preco_centavos: centavos,
        prazo_dias_uteis: Number(prazo) > 0 ? Math.round(Number(prazo)) : 0,
      })
      setServicoId('')
      setPreco('')
      setPrazo('')
      setEstado('orcado')
      setAberto(false)
      onAviso('Serviço registrado no orçamento.')
      await onMudou()
    } catch (err) {
      onErro(getErrorMessage(err))
    } finally {
      setSalvando(false)
    }
  }

  async function mudarEstado(p: PedidoLinha, novo: string) {
    onErro('')
    try {
      await pb.collection('pedidos').update(p.id, { estado: novo })
      onAviso('Estado do serviço atualizado.')
      await onMudou()
    } catch (err) {
      onErro(getErrorMessage(err))
    }
  }

  const ativos = pedidos.filter((p) => p.estado !== 'cancelado')

  return (
    <div>
      {pedidos.length === 0 ? (
        <p className="mt-2 text-base">Nenhum serviço registrado ainda.</p>
      ) : (
        <ul className="mt-2">
          {pedidos.map((p) => (
            <li
              key={p.id}
              className="flex items-start justify-between gap-3 border-t-2 border-dashed border-[#141414]/35 py-2 text-base"
            >
              <div className="min-w-0">
                <span className={p.estado === 'cancelado' ? 'line-through opacity-60' : ''}>
                  {p.expand?.servico?.nome || p.expand?.servico?.titulo || 'Serviço'}
                </span>
                <label className="mt-1 block text-xs">
                  <span className="sr-only">Estado do serviço</span>
                  <select
                    value={p.estado || 'orcado'}
                    onChange={(e) => mudarEstado(p, e.target.value)}
                    className="rounded-[4px_10px_4px_10px] border-2 border-[#141414] bg-white px-2 py-1 text-xs font-bold"
                  >
                    {Object.entries(ESTADOS).map(([valor, rotulo]) => (
                      <option key={valor} value={valor}>
                        {rotulo}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <strong className={p.estado === 'cancelado' ? 'line-through opacity-60' : ''}>
                {reais(p.preco_centavos)}
              </strong>
            </li>
          ))}
          <li className="flex justify-between border-t-[3px] border-[#141414] pt-2 text-lg font-extrabold">
            <span>Total (sem cancelados)</span>
            <span>{reais(ativos.reduce((s, p) => s + (p.preco_centavos ?? 0), 0))}</span>
          </li>
        </ul>
      )}

      {!aberto ? (
        <button type="button" onClick={abrir} className={`${botao} mt-4`}>
          Registrar serviço
        </button>
      ) : (
        <form
          onSubmit={registrar}
          className="mt-4 space-y-3 rounded-[4px_20px_4px_20px] border-[3px] border-dashed border-[#141414] bg-[#FFF6E5] p-4"
        >
          <label className="block text-sm font-bold">
            Serviço
            <select
              value={servicoId}
              onChange={(e) => escolher(e.target.value)}
              className={`${campo} mt-1`}
              required
            >
              <option value="">{servicos ? 'Escolha…' : 'Carregando…'}</option>
              {(servicos ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {CAMADAS[s.camada] ? `${CAMADAS[s.camada]} · ` : ''}
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold">
              Valor total combinado (R$)
              <input
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                inputMode="decimal"
                placeholder="Ex.: 350,00"
                className={`${campo} mt-1`}
                required
              />
            </label>
            <label className="block text-sm font-bold">
              Prazo (dias úteis)
              <input
                value={prazo}
                onChange={(e) => setPrazo(e.target.value)}
                inputMode="numeric"
                placeholder="Ex.: 5"
                className={`${campo} mt-1`}
              />
            </label>
          </div>
          <label className="block text-sm font-bold">
            Situação
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value)}
              className={`${campo} mt-1`}
            >
              <option value="orcado">Apenas orçado</option>
              <option value="aprovado">Aprovado pelo autor (aceite externo comprovado)</option>
            </select>
          </label>
          <p className="text-xs">
            Registro manual de serviço já negociado. Informe o valor TOTAL (quantidade × preço por
            unidade), não o valor unitário. Prefira a proposta comercial acima; marque aprovado
            somente com aceite comprovado do autor.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={salvando} className={botao}>
              {salvando ? 'Registrando…' : 'Registrar'}
            </button>
            <button
              type="button"
              onClick={() => setAberto(false)}
              className="min-h-[48px] rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-white px-4 text-base font-bold"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
