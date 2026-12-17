/* Minha área: acompanhamento de uma obra pelo autor (aprovações, etapas, arquivos e recados) */
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import OrcamentoComercial from '@/components/OrcamentoComercial'
import pb from '@/lib/pocketbase/client'
import ApoAudio from '@/components/ApoAudio'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import FalarComEditor from '@/components/FalarComEditor'
import { CORES, Destaque, Fita, Seta } from '@/components/pop'
import {
  STATUS_ENTREGA,
  dataBR,
  etapasDaObra,
  situacaoEtapa,
  urlArquivo,
  type Entrega,
  type ObraEditorial,
  type Recado,
} from '@/lib/editorial'

const campo =
  'w-full rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-white px-3 py-3 text-[17px] outline-none focus:shadow-[4px_4px_0_#1E9BD7]'

function Pendente({ e, aoResponder }: { e: Entrega; aoResponder: () => void }) {
  const [modo, setModo] = useState<'' | 'ajustes'>('')
  const [comentario, setComentario] = useState('')
  const [anexo, setAnexo] = useState<File | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')

  async function responder(decisao: 'aprovar' | 'ajustes', ev?: FormEvent) {
    ev?.preventDefault()
    if (decisao === 'ajustes' && !comentario.trim()) return setErro('Conte o que você quer mudar.')
    setErro('')
    setEnviando(true)
    try {
      const dados = new FormData()
      dados.append('decisao', decisao)
      if (comentario.trim()) dados.append('comentario', comentario.trim())
      if (anexo) dados.append('anexo', anexo)
      await pb.send(`/backend/v1/entregas/${e.id}/responder`, { method: 'POST', body: dados })
      aoResponder()
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <article className="rounded-[4px_30px_4px_30px] border-[3px] border-[#141414] bg-[#F9C6DD] p-[18px] shadow-[6px_6px_0_#141414]">
      <Fita>Precisa de você</Fita>
      <h2 className="mt-3 text-2xl font-extrabold leading-tight">{e.titulo}</h2>
      <p className="mt-1.5 text-base leading-snug">
        Confira com calma. Se estiver tudo certo, aprove. Se não, conte o que mudar.
      </p>
      <a
        href={urlArquivo(e, e.arquivo)}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex min-h-[52px] items-center justify-between gap-3 rounded-[4px_18px_4px_18px] border-[3px] border-[#141414] bg-white px-4 text-base font-extrabold"
      >
        Abrir o arquivo
        <Seta />
      </a>
      {erro && (
        <p role="alert" className="mt-3 font-bold">
          {erro}
        </p>
      )}
      {modo === '' ? (
        <div className="mt-4 flex flex-col gap-3">
          <button
            type="button"
            disabled={enviando}
            onClick={() => responder('aprovar')}
            className="botao-pop flex min-h-[58px] items-center justify-between rounded-[6px_28px_6px_28px] border-[3px] border-[#141414] bg-[#1FA463] px-[18px] text-lg font-extrabold shadow-[5px_5px_0_#141414] disabled:opacity-60"
          >
            {enviando ? 'Enviando…' : 'Aprovar'}
            <svg width="24" height="20" viewBox="0 0 24 20" aria-hidden="true">
              <path
                d="M2 10 L9 17 L22 3"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => setModo('ajustes')}
            className="botao-pop flex min-h-[58px] items-center justify-between rounded-[28px_6px_28px_6px] border-[3px] border-[#141414] bg-[#FFF6E5] px-[18px] text-lg font-bold shadow-[5px_5px_0_#141414]"
          >
            Pedir ajustes
            <Seta />
          </button>
        </div>
      ) : (
        <form onSubmit={(ev) => responder('ajustes', ev)} className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-[15px] font-bold">O que você quer mudar?</span>
            <textarea
              rows={4}
              maxLength={4000}
              className={campo}
              value={comentario}
              onChange={(ev) => setComentario(ev.target.value)}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[15px] font-bold">
              Anexo (opcional): página marcada, foto ou arquivo
            </span>
            <input
              className={campo}
              type="file"
              accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
              onChange={(ev) => setAnexo(ev.target.files?.[0] ?? null)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <button
              disabled={enviando}
              className="botao-pop inline-flex min-h-[56px] items-center gap-3 rounded-[6px_28px_6px_28px] border-[3px] border-[#141414] bg-[#FFC727] px-6 text-lg font-extrabold shadow-[5px_5px_0_#141414] disabled:opacity-60"
            >
              {enviando ? 'Enviando…' : 'Enviar os ajustes'}
              <Seta />
            </button>
            <button
              type="button"
              onClick={() => setModo('')}
              className="min-h-[44px] text-base font-bold underline decoration-[#141414] decoration-2 underline-offset-4"
            >
              Voltar
            </button>
          </div>
        </form>
      )}
    </article>
  )
}

export default function ObraAutor() {
  const { id = '' } = useParams()
  const [obra, setObra] = useState<ObraEditorial | null>(null)
  const [entregas, setEntregas] = useState<Entrega[]>([])
  const [recados, setRecados] = useState<Recado[]>([])
  const [erro, setErro] = useState('')

  const carregar = useCallback(async () => {
    try {
      const o = await pb.collection('obras').getOne<ObraEditorial>(id)
      setObra(o)
      const f = pb.filter('obra = {:id}', { id })
      const [e, r] = await Promise.all([
        pb
          .collection('entregas')
          .getFullList<Entrega>({ filter: f, sort: '-created' })
          .catch(() => []),
        pb
          .collection('recados')
          .getFullList<Recado>({ filter: f, sort: '-created', expand: 'autor_recado' })
          .catch(() => []),
      ])
      setEntregas(e)
      setRecados(r)
    } catch (err) {
      setErro(getErrorMessage(err))
    }
  }, [id])

  useEffect(() => {
    if (pb.authStore.isValid) carregar()
  }, [carregar])

  if (!pb.authStore.isValid) {
    return (
      <section className="mx-auto max-w-xl px-5 py-14 font-pop">
        <p className="text-lg">Entre na sua conta para acompanhar a obra.</p>
        <Link
          to="/minha-area"
          className="mt-4 inline-flex min-h-[44px] items-center gap-2 font-bold underline decoration-[#EC3D8A] decoration-[3px] underline-offset-[6px]"
        >
          Ir para a Minha área
          <Seta />
        </Link>
      </section>
    )
  }
  if (!obra)
    return <p className="mx-auto max-w-xl px-5 py-14 font-pop text-lg">{erro || 'Carregando…'}</p>

  const pendentes = entregas.filter((e) => e.status === 'aguardando_autor')
  const prazos = obra.prazos_etapas ?? {}

  return (
    <section className="mx-auto max-w-xl space-y-7 px-4 py-6 font-pop text-[#141414]">
      <div>
        <Link
          to="/minha-area"
          className="inline-flex min-h-[44px] items-center gap-2 text-base font-bold"
        >
          <span className="rotate-180">
            <Seta />
          </span>
          Minhas obras
        </Link>
        <h1 className="mt-2 text-[38px] font-extrabold leading-[1.1] [font-stretch:82%]">
          <Destaque cor={CORES.amarelo} giro={-2}>
            {obra.titulo}
          </Destaque>
        </h1>
      </div>

      <OrcamentoComercial key={id} obraId={id} onMudou={carregar} />
      <ApoAudio key={id} obraId={id} />

      {pendentes.map((e) => (
        <Pendente key={e.id} e={e} aoResponder={carregar} />
      ))}

      <section
        aria-labelledby="t-onde"
        className="rounded-[4px_4px_32px_4px] border-[3px] border-[#141414] bg-white px-3.5 pb-3.5 pt-[18px] shadow-[6px_6px_0_#1E9BD7]"
      >
        <h2 id="t-onde" className="ml-1 text-2xl font-extrabold">
          Onde está o seu livro
        </h2>
        <ol className="mt-3">
          {etapasDaObra(obra).map((e, i, todas) => {
            const st = situacaoEtapa(obra, e.codigo)
            const info =
              st === 'feita'
                ? 'Concluída'
                : st === 'atual'
                  ? `Agora${prazos[e.codigo] ? ` · previsão ${dataBR(prazos[e.codigo] + 'T12:00:00')}` : ''}`
                  : prazos[e.codigo]
                    ? `Previsão ${dataBR(prazos[e.codigo] + 'T12:00:00')}`
                    : 'A seguir'
            return (
              <li key={e.codigo} className="grid grid-cols-[30px_1fr] gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className="h-[26px] w-[26px] flex-none rounded-full border-[3px] border-[#141414]"
                    style={{
                      background:
                        st === 'feita' ? '#1FA463' : st === 'atual' ? '#FFC727' : '#FFF6E5',
                    }}
                  />
                  {i < todas.length - 1 && (
                    <span
                      className="min-h-[22px] w-1 flex-1"
                      style={{ background: st === 'feita' ? '#141414' : 'rgba(20,20,20,.25)' }}
                    />
                  )}
                </div>
                <div className="pb-4">
                  <p
                    className={`text-lg leading-tight ${st === 'atual' ? 'font-extrabold' : 'font-bold'}`}
                  >
                    {e.nome}
                  </p>
                  <p className="text-sm text-muted-foreground">{info}</p>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      <section
        aria-labelledby="t-arq"
        className="rounded-[4px_32px_4px_4px] border-[3px] border-[#141414] bg-white p-[18px] shadow-[6px_6px_0_#FFC727]"
      >
        <h2 id="t-arq" className="text-2xl font-extrabold">
          Arquivos da editora
        </h2>
        {entregas.length === 0 && (
          <p className="mt-2 text-muted-foreground">
            Os arquivos aparecem aqui assim que a equipe enviar.
          </p>
        )}
        <ul className="mt-2">
          {entregas.map((e) => (
            <li key={e.id}>
              <a
                href={urlArquivo(e, e.arquivo)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[60px] items-center justify-between gap-3 border-t-2 border-dashed border-[#141414]/30 py-2"
              >
                <span className="min-w-0">
                  <span className="block text-base font-extrabold">{e.titulo}</span>
                  <span className="block text-[13px] text-muted-foreground">
                    {STATUS_ENTREGA[e.status ?? 'enviada'].rotulo} · {dataBR(e.created)}
                  </span>
                </span>
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 22 22"
                  aria-hidden="true"
                  className="flex-none"
                >
                  <path
                    d="M11 2 V15 M5 9 L11 15 L17 9 M3 20 H19"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="t-rec"
        className="rounded-[32px_4px_32px_4px] border-[3px] border-[#141414] bg-white p-[18px] shadow-[6px_6px_0_#EC3D8A]"
      >
        <h2 id="t-rec" className="text-2xl font-extrabold">
          Recados da equipe
        </h2>
        {recados.length === 0 && (
          <p className="mt-2 text-muted-foreground">Nenhum recado por enquanto.</p>
        )}
        <ul className="mt-3 space-y-2.5">
          {recados.map((r) => (
            <li
              key={r.id}
              className="rounded-[4px_14px_14px_14px] border-2 border-[#141414] bg-[#FFF6E5] px-3 py-2"
            >
              <p className="text-[13px] font-bold text-muted-foreground">
                {r.expand?.autor_recado?.name || 'Equipe'} · {dataBR(r.created)}
              </p>
              <p className="mt-1 whitespace-pre-line text-base leading-snug">{r.texto}</p>
            </li>
          ))}
        </ul>
        <FalarComEditor>
          <button
            type="button"
            className="botao-pop mt-4 flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[26px_6px_26px_6px] border-[3px] border-[#141414] bg-[#FFF6E5] px-4 text-[17px] font-bold shadow-[4px_4px_0_#1FA463]"
          >
            Falar com o editor no WhatsApp
            <Seta />
          </button>
        </FalarComEditor>
      </section>
    </section>
  )
}
