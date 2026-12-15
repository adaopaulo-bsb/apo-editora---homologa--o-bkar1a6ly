import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import pb from '@/lib/pocketbase/client'
import { ehEditor, urlArquivoSeguro, dataBR } from '@/lib/editorial'
import { getErrorMessage } from '@/lib/pocketbase/errors'

type Plano = Registro & {
  titulo: string
  roteiro_json: string
  reserva: number
  fingerprint: string
  created: string
}

type Registro = { collectionId: string; collectionName: string; id: string }

type EntregaAudio = Registro & {
  titulo: string
  arquivo: string
  status: 'aguardando_autor' | 'aprovada' | 'ajustes_pedidos'
  comentario_autor?: string
  respondida_em?: string
  created: string
  roteiro?: string
}

const campo =
  'w-full rounded-[4px_14px_4px_14px] border-[3px] border-[#141414] bg-white px-3 py-3 text-[17px] outline-none focus:shadow-[4px_4px_0_#1E9BD7]'

const botao =
  'botao-pop inline-flex min-h-[52px] items-center gap-2 rounded-[6px_28px_6px_28px] border-[3px] border-[#141414] px-5 text-[17px] font-extrabold shadow-[5px_5px_0_#141414] disabled:opacity-60'

// APO Audiolivros — painel do editor (roteiro simulado e envio de MP3) e do
// autor (escuta protegida, aprovação ou pedido de ajustes).
export default function ApoAudio({ obraId }: { obraId: string }) {
  const editor = ehEditor()
  const [planos, setPlanos] = useState<Plano[]>([])
  const [entregas, setEntregas] = useState<EntregaAudio[]>([])
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [tags, setTags] = useState('')
  const [direitos, setDireitos] = useState(false)
  const [revisao, setRevisao] = useState(false)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [autorRespondendo, setAutorRespondendo] = useState<string | null>(null)
  const [comentario, setComentario] = useState('')
  const [urlOuvir, setUrlOuvir] = useState<string | null>(null)
  const inputArquivo = useRef<HTMLInputElement>(null)

  const carregar = useCallback(async () => {
    setCarregando(true)
    try {
      const filtro = pb.filter('obra = {:id}', { id: obraId })
      const opcoes = { filter: filtro, sort: '-created' } as const
      const listaPlanos = editor
        ? await pb
            .collection('apo_audio_roteiros')
            .getFullList<Plano>(opcoes)
            .catch(() => [])
        : []
      const listaEntregas = await pb
        .collection('apo_audio_entregas')
        .getFullList<EntregaAudio>(opcoes)
        .catch(() => [])
      setPlanos(listaPlanos)
      setEntregas(listaEntregas)
      setErro('')
      setAviso('')
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setCarregando(false)
    }
  }, [obraId, editor])

  useEffect(() => {
    if (pb.authStore.isValid) void carregar()
    else setCarregando(false)
  }, [carregar])

  // Editor: salvar roteiro simulado (zero créditos, sem rede; ElevenLabs nunca é chamada).
  async function salvarRoteiro(ev: FormEvent) {
    ev.preventDefault()
    setErro('')
    setAviso('')
    if (!direitos) {
      setErro('Confirme a autorização de uso da obra e da voz.')
      return
    }
    setEnviando(true)
    try {
      await pb.collection('apo_audio_roteiros').create({
        obra: obraId,
        titulo: titulo.trim(),
        texto_original: texto,
        tags,
        direitos_confirmados: true,
      })
      setAviso('Roteiro simulado salvo (zero créditos). Baixe o JSON e produza na ponte local.')
      setTitulo('')
      setTexto('')
      setTags('')
      setDireitos(false)
      await carregar()
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setEnviando(false)
    }
  }

  // Editor: importar MP3 já produzido e revisado (até 25 MB, audio/mpeg).
  async function enviarMp3(ev: FormEvent) {
    ev.preventDefault()
    setErro('')
    setAviso('')
    if (!arquivo) {
      setErro('Escolha o arquivo MP3.')
      return
    }
    if (arquivo.size > 25 * 1024 * 1024) {
      setErro('O arquivo deve ter até 25 MB.')
      return
    }
    if (arquivo.type && arquivo.type !== 'audio/mpeg') {
      setErro('Use um arquivo MP3 (audio/mpeg).')
      return
    }
    if (!direitos || !revisao) {
      setErro('Confirme os direitos e a revisão artística e textual.')
      return
    }
    setEnviando(true)
    try {
      const dados = new FormData()
      dados.append('obra', obraId)
      dados.append('titulo', titulo.trim() || arquivo.name)
      dados.append('arquivo', arquivo)
      dados.append('direitos_confirmados', 'true')
      dados.append('revisao_confirmada', 'true')
      await pb.collection('apo_audio_entregas').create(dados)
      setAviso('Versão de áudio registrada e visível ao autor em Minha área.')
      setTitulo('')
      setArquivo(null)
      if (inputArquivo.current) inputArquivo.current.value = ''
      setDireitos(false)
      setRevisao(false)
      await carregar()
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setEnviando(false)
    }
  }

  // Autor: aprovar ou pedir ajustes (uma resposta por versão; rota do hook).
  async function responder(id: string, decisao: 'aprovar' | 'ajustes') {
    setErro('')
    setAviso('')
    if (decisao === 'ajustes' && !comentario.trim()) {
      setErro('Conte o que você quer mudar.')
      return
    }
    setEnviando(true)
    try {
      await pb.send(`/backend/v1/audiolivros/${id}/responder`, {
        method: 'POST',
        body: JSON.stringify({ decisao, comentario: comentario.trim() }),
        headers: { 'Content-Type': 'application/json' },
      })
      setAviso(decisao === 'aprovar' ? 'Aprovação registrada.' : 'Pedido de ajustes enviado.')
      setAutorRespondendo(null)
      setComentario('')
      await carregar()
    } catch (err) {
      setErro(getErrorMessage(err))
    } finally {
      setEnviando(false)
    }
  }

  // Reprodução com URL assinada de curta duração (campo arquivo protegido).
  async function ouvir(entrega: EntregaAudio) {
    try {
      setErro('')
      setUrlOuvir(await urlArquivoSeguro(entrega, entrega.arquivo))
    } catch (err) {
      setErro(getErrorMessage(err))
    }
  }

  async function baixar(entrega: EntregaAudio) {
    try {
      setErro('')
      const url = await urlArquivoSeguro(entrega, entrega.arquivo, true)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setErro(getErrorMessage(err))
    }
  }

  if (!pb.authStore.isValid)
    return <p className="font-pop text-base">Entre na sua conta para ver o áudio da obra.</p>

  if (carregando) return <p className="font-pop text-base">Carregando…</p>

  return (
    <section
      aria-labelledby="apo-audio-titulo"
      className="rounded-[4px_4px_32px_4px] border-[3px] border-[#141414] bg-white p-[18px] font-pop shadow-[6px_6px_0_#1E9BD7]"
    >
      <h2 id="apo-audio-titulo" className="text-2xl font-extrabold">
        APO Audiolivros
      </h2>
      <p className="mt-1 text-[15px] leading-snug text-muted-foreground">
        {editor
          ? 'Prepare o roteiro simulado (salvar usa zero créditos), baixe o JSON e produza no laboratório local. Depois envie aqui o MP3 revisado para o autor.'
          : 'Ouça, baixe e responda a versão de áudio da sua obra. Cada versão recebe uma resposta.'}
      </p>

      <p role="alert" aria-live="assertive" className="min-h-[20px] font-bold text-[#B3261E]">
        {erro}
      </p>
      <p role="status" aria-live="polite" className="min-h-[20px] font-bold">
        {aviso}
      </p>

      {editor ? (
        <div className="space-y-6">
          <form onSubmit={salvarRoteiro} className="space-y-3" aria-label="Novo roteiro simulado">
            <h3 className="text-lg font-extrabold">Novo roteiro simulado</h3>
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-bold">Título</span>
              <input
                className={campo}
                value={titulo}
                onChange={(ev) => setTitulo(ev.target.value)}
                required
                maxLength={300}
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-bold">Texto original</span>
              <textarea
                className={`${campo} min-h-[120px]`}
                value={texto}
                onChange={(ev) => setTexto(ev.target.value)}
                required
                maxLength={7000}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-bold">
                Direção por bloco — Audio Tags por parágrafo (opcional)
              </span>
              <textarea
                className={`${campo} min-h-[80px]`}
                value={tags}
                onChange={(ev) => setTags(ev.target.value)}
                maxLength={6000}
              />
            </label>
            <label className="flex items-start gap-2 text-[15px] font-bold">
              <input
                type="checkbox"
                className="mt-1"
                checked={direitos}
                onChange={(ev) => setDireitos(ev.target.checked)}
              />
              Confirmo a autorização de uso da obra e da voz
            </label>
            <button type="submit" disabled={enviando} className={`${botao} bg-[#FFC727]`}>
              {enviando ? 'Salvando…' : 'Salvar roteiro simulado'}
            </button>
          </form>

          <form onSubmit={enviarMp3} className="space-y-3" aria-label="Enviar versão de áudio">
            <h3 className="text-lg font-extrabold">Enviar versão de áudio (MP3)</h3>
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-bold">Título da versão</span>
              <input
                className={campo}
                value={titulo}
                onChange={(ev) => setTitulo(ev.target.value)}
                required
                maxLength={300}
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-[15px] font-bold">Arquivo MP3 (até 25 MB)</span>
              <input
                ref={inputArquivo}
                className={campo}
                type="file"
                accept="audio/mpeg,.mp3"
                onChange={(ev) => setArquivo(ev.target.files?.[0] ?? null)}
              />
            </label>
            <label className="flex items-start gap-2 text-[15px] font-bold">
              <input
                type="checkbox"
                className="mt-1"
                checked={direitos}
                onChange={(ev) => setDireitos(ev.target.checked)}
              />
              Confirmo a autorização de uso da obra e da voz
            </label>
            <label className="flex items-start gap-2 text-[15px] font-bold">
              <input
                type="checkbox"
                className="mt-1"
                checked={revisao}
                onChange={(ev) => setRevisao(ev.target.checked)}
              />
              Confirmo a revisão artística e textual da gravação
            </label>
            <button type="submit" disabled={enviando} className={`${botao} bg-[#1FA463]`}>
              {enviando ? 'Enviando…' : 'Enviar versão ao autor'}
            </button>
          </form>

          {planos.length > 0 && (
            <div>
              <h3 className="text-lg font-extrabold">Roteiros salvos</h3>
              <ul className="mt-2 space-y-2">
                {planos.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-[4px_14px_14px_14px] border-2 border-[#141414] bg-[#FFF6E5] px-3 py-2"
                  >
                    <p className="text-base font-extrabold">{p.titulo}</p>
                    <p className="text-[13px] text-muted-foreground">
                      Reserva: {p.reserva} créditos · {dataBR(p.created)}
                    </p>
                    <a
                      href={URL.createObjectURL(
                        new Blob([p.roteiro_json || '{}'], { type: 'application/json' }),
                      )}
                      download={`roteiro-${p.fingerprint || p.id}.json`}
                      className="text-[15px] font-bold underline decoration-2 underline-offset-4"
                    >
                      Baixar JSON do roteiro
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {entregas.length === 0 && (
            <p className="text-[15px] text-muted-foreground">
              Nenhuma versão de áudio enviada ainda.
            </p>
          )}
          {entregas.map((entrega) => (
            <article
              key={entrega.id}
              className="rounded-[4px_14px_14px_14px] border-2 border-[#141414] bg-[#FFF6E5] px-3 py-2"
            >
              <p className="text-base font-extrabold">{entrega.titulo}</p>
              <p className="text-[13px] text-muted-foreground">
                {entrega.status === 'aguardando_autor'
                  ? 'Aguardando a sua resposta'
                  : entrega.status === 'aprovada'
                    ? 'Aprovada'
                    : 'Ajustes pedidos'}{' '}
                · {dataBR(entrega.created)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => ouvir(entrega)}
                  className="min-h-[44px] font-bold underline decoration-2 underline-offset-4"
                >
                  Ouvir
                </button>
                <button
                  type="button"
                  onClick={() => baixar(entrega)}
                  className="min-h-[44px] font-bold underline decoration-2 underline-offset-4"
                >
                  Baixar
                </button>
              </div>
              {urlOuvir && <audio controls src={urlOuvir} className="mt-2 w-full" />}
              {entrega.status === 'aguardando_autor' && (
                <div className="mt-2 space-y-2">
                  {autorRespondendo !== entrega.id && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={`${botao} min-h-[44px] bg-[#FFC727] px-3 text-[15px]`}
                        onClick={() => {
                          setAutorRespondendo(entrega.id)
                          setComentario('')
                        }}
                      >
                        Aprovar versão
                      </button>
                      <button
                        type="button"
                        className={`${botao} min-h-[44px] bg-white px-3 text-[15px]`}
                        onClick={() => {
                          setAutorRespondendo(entrega.id)
                          setComentario('')
                        }}
                      >
                        Pedir ajustes
                      </button>
                    </div>
                  )}
                  {autorRespondendo === entrega.id && (
                    <form
                      onSubmit={(ev) => {
                        ev.preventDefault()
                        void responder(entrega.id, comentario.trim() ? 'ajustes' : 'aprovar')
                      }}
                      className="space-y-2"
                    >
                      <label className="block">
                        <span className="mb-1.5 block text-[15px] font-bold">
                          Recado ao editor (opcional para aprovar, necessário para ajustes)
                        </span>
                        <textarea
                          className={`${campo} min-h-[70px]`}
                          value={comentario}
                          onChange={(ev) => setComentario(ev.target.value)}
                          maxLength={4000}
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={enviando}
                          className={`${botao} min-h-[44px] bg-[#1FA463] px-3 text-[15px]`}
                        >
                          {enviando ? 'Enviando…' : 'Enviar resposta'}
                        </button>
                        <button
                          type="button"
                          className={`${botao} min-h-[44px] bg-white px-3 text-[15px]`}
                          onClick={() => setAutorRespondendo(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
