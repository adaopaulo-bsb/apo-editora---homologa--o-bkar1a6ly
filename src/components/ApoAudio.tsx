import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import pb from '@/lib/pocketbase/client'
import { ehEditor, urlArquivoSeguro, dataBR } from '@/lib/editorial'
import { getErrorMessage } from '@/lib/pocketbase/errors'

type Plano = {
  id: string
  titulo: string
  roteiro_json: string
  reserva: number
  created: string
}
type EntregaAudio = {
  id: string
  collectionId: string
  collectionName: string
  titulo: string
  arquivo: string
  created: string
  roteiro?: string
  status: 'aguardando_autor' | 'aprovada' | 'ajustes_pedidos'
  comentario_autor?: string
}
const labels = {
  aguardando_autor: 'Aguardando autor',
  aprovada: 'Aprovada pelo autor',
  ajustes_pedidos: 'Ajustes pedidos',
}
const box =
  'space-y-4 rounded-[4px_28px_4px_28px] border-[3px] border-[#141414] bg-white p-5 shadow-[5px_5px_0_#1E9BD7]'
const field = 'w-full rounded-[4px_14px_4px_14px] border-2 border-[#141414] px-3 py-2'
const btn =
  'inline-flex min-h-[44px] items-center justify-center rounded-[4px_14px_4px_14px] border-2 border-[#141414] bg-[#FFC727] px-4 py-2 font-extrabold disabled:opacity-50'
function downloadPlan(p: Plano) {
  const payload = { ...JSON.parse(p.roteiro_json), plan_id: p.id }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'APO-roteiro-' + p.id + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function AudioSeguro({ item }: { item: EntregaAudio }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  async function abrir() {
    setBusy(true)
    setError('')
    try {
      const u = await urlArquivoSeguro(item, item.arquivo)
      if (mounted.current) setUrl(u)
    } catch {
      if (mounted.current) setError('Não foi possível liberar o áudio. Entre novamente.')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  async function baixar() {
    setBusy(true)
    setError('')
    try {
      const a = document.createElement('a')
      a.href = await urlArquivoSeguro(item, item.arquivo, true)
      a.download = item.arquivo
      a.rel = 'noreferrer'
      a.click()
    } catch {
      if (mounted.current) setError('Não foi possível baixar o áudio.')
    } finally {
      if (mounted.current) setBusy(false)
    }
  }
  return (
    <div className="space-y-2">
      {url && (
        <audio
          className="w-full"
          controls
          preload="none"
          src={url}
          onError={() => {
            setUrl('')
            setError('Áudio indisponível ou acesso expirado. Tente abrir novamente.')
          }}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={busy} onClick={abrir}>
          {url ? 'Renovar acesso' : 'Ouvir áudio'}
        </button>
        <button type="button" className={btn} disabled={busy} onClick={baixar}>
          Baixar MP3
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
function Responder({ item, recarregar }: { item: EntregaAudio; recarregar: () => Promise<void> }) {
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  async function responder(decisao: 'aprovar' | 'ajustes') {
    if (lock.current) return
    if (decisao === 'ajustes' && !comment.trim()) {
      setError('Descreva os ajustes.')
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await pb.send('/backend/v1/audiolivros/' + item.id + '/responder', {
        method: 'POST',
        body: { decisao, comentario: comment },
      })
      await recarregar()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <div className="space-y-2">
      <label className="block font-bold">
        Comentário ou ajustes
        <textarea
          className={field}
          rows={3}
          maxLength={4000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={busy} onClick={() => responder('aprovar')}>
          Aprovar versão
        </button>
        <button type="button" className={btn} disabled={busy} onClick={() => responder('ajustes')}>
          Pedir ajustes
        </button>
      </div>
    </div>
  )
}
export default function ApoAudio({
  obraId,
  editorial = false,
}: {
  obraId: string
  editorial?: boolean
}) {
  const editor = editorial && ehEditor()
  const [plans, setPlans] = useState<Plano[]>([])
  const [editions, setEditions] = useState<EntregaAudio[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [titulo, setTitulo] = useState('')
  const [source, setSource] = useState('')
  const [tags, setTags] = useState('')
  const [rights, setRights] = useState(false)
  const [editionTitle, setEditionTitle] = useState('')
  const [selected, setSelected] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [editionRights, setEditionRights] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadKey = useRef('')
  const load = useCallback(async () => {
    setError('')
    try {
      const filter = pb.filter('obra = {:id}', { id: obraId })
      const [ed, pl] = await Promise.all([
        pb.collection('apo_audio_entregas').getFullList<EntregaAudio>({ filter, sort: '-created' }),
        editor
          ? pb.collection('apo_audio_roteiros').getFullList<Plano>({ filter, sort: '-created' })
          : Promise.resolve([] as Plano[]),
      ])
      setPlans(pl)
      setEditions(ed)
    } catch (err) {
      setError('Audiolivros indisponível: ' + getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [obraId, editor])
  useEffect(() => {
    void load()
  }, [load])
  async function savePlan(e: FormEvent) {
    e.preventDefault()
    if (lock.current || !editor) return
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const p = await pb.collection('apo_audio_roteiros').create<Plano>({
        obra: obraId,
        titulo: titulo.trim(),
        texto_original: source,
        tags,
        direitos_confirmados: rights,
      })
      setSelected(p.id)
      setNotice('Roteiro simulado registrado. Nenhum áudio gerado e nenhum crédito usado.')
      setTitulo('')
      setSource('')
      setTags('')
      setRights(false)
      await load()
    } catch (err) {
      setError(getErrorMessage(err) + ' Se o roteiro já existir, reutilize-o no histórico.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function upload(e: FormEvent) {
    e.preventDefault()
    if (lock.current || !editor || !file) return
    if (
      !editionRights ||
      !reviewed ||
      !/\.mp3$/i.test(file.name) ||
      file.size > 26214400 ||
      file.size === 0
    ) {
      setError('Confirme direitos e revisão. Escolha um MP3 não vazio de até 25 MB.')
      return
    }
    lock.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const body = new FormData()
      if (!uploadKey.current) uploadKey.current = crypto.randomUUID()
      body.append('chave_envio', uploadKey.current)
      body.append('obra', obraId)
      body.append('titulo', editionTitle.trim())
      body.append('arquivo', file)
      body.append('direitos_confirmados', 'true')
      body.append('revisao_confirmada', 'true')
      if (selected) body.append('roteiro', selected)
      await pb.collection('apo_audio_entregas').create(body)
      setNotice('Nova versão disponibilizada ao autor para avaliação.')
      uploadKey.current = ''
      setFile(null)
      if (fileInput.current) fileInput.current.value = ''
      setEditionTitle('')
      setEditionRights(false)
      setReviewed(false)
      await load()
    } catch (err) {
      setError(getErrorMessage(err) + ' Confira o histórico antes de repetir o envio.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <section className={box} aria-label="APO Audiolivros">
      <div>
        <h2 className="text-2xl font-extrabold">APO Audiolivros</h2>
        <p className="text-sm text-muted-foreground">
          {editor
            ? 'Direção artística, roteiro e homologação vinculados à obra. Produção no laboratório local.'
            : 'Escute as versões enviadas pela equipe e aprove ou solicite ajustes.'}
        </p>
      </div>
      {loading && <p>Carregando audiolivros…</p>}
      {error && (
        <p role="alert" className="rounded bg-[#FFE3D9] p-3 font-bold">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded bg-[#9FDDB9] p-3">
          {notice}
        </p>
      )}
      {!loading && (
        <button className={btn} type="button" onClick={() => void load()} disabled={busy}>
          Atualizar histórico
        </button>
      )}
      {editor && (
        <div className="space-y-6">
          <form onSubmit={savePlan} className="space-y-3 border-t-2 border-[#141414] pt-4">
            <h3 className="text-xl font-extrabold">Preparar roteiro</h3>
            <p className="text-sm">
              Eleven v4 · estabilidade 50% · similaridade 75% · seed 20261209 (não determinístico).
              O perfil vocal é validado no laboratório.
            </p>
            <label className="block font-bold">
              Título do trecho
              <input
                required
                maxLength={300}
                className={field}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
              />
            </label>
            <label className="block font-bold">
              Texto original
              <textarea
                required
                rows={8}
                maxLength={7000}
                className={field}
                value={source}
                onChange={(e) => setSource(e.target.value)}
              />
            </label>
            <p className="text-sm">
              {Array.from(source).length.toLocaleString('pt-BR')} caracteres · Separe os blocos
              narrativos por linhas em branco. Até 3.000 caracteres narrados por bloco, incluindo
              tags.
            </p>
            <label className="block font-bold">
              Audio Tags por bloco (opcional)
              <textarea
                rows={4}
                maxLength={6000}
                className={field}
                placeholder={'[warm, intimate narration]\n[reflective, restrained emotion]'}
                value={tags}
                onChange={(e) => setTags(e.target.value)}
              />
            </label>
            <p className="text-sm">
              Uma linha de tags por bloco, na ordem. Linhas vazias representam blocos sem tags. O
              texto original não será reescrito.
            </p>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                required
                checked={rights}
                onChange={(e) => setRights(e.target.checked)}
              />{' '}
              Confirmo a autorização de uso da obra e da voz.
            </label>
            <button disabled={busy || loading} className={btn}>
              Simular e salvar roteiro (0 créditos)
            </button>
          </form>
          {plans.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-extrabold text-lg">Roteiros registrados</h3>
              {plans.map((p) => (
                <article key={p.id} className="rounded border-2 border-[#141414] p-3 space-y-2">
                  <p className="font-bold">
                    {p.titulo} · {dataBR(p.created)}
                  </p>
                  <p>
                    Reserva preventiva: {p.reserva.toLocaleString('pt-BR')} créditos / lote. O saldo
                    acumulado é controlado pelo laboratório.
                  </p>
                  <button type="button" className={btn} onClick={() => downloadPlan(p)}>
                    Exportar roteiro para o laboratório
                  </button>
                  <details>
                    <summary>Conferir roteiro e contexto</summary>
                    <pre className="whitespace-pre-wrap break-words text-xs">{p.roteiro_json}</pre>
                  </details>
                </article>
              ))}
            </div>
          )}
          <form onSubmit={upload} className="space-y-3 border-t-2 border-[#141414] pt-4">
            <h3 className="text-xl font-extrabold">Disponibilizar áudio revisado</h3>
            <p className="text-sm">
              Importe o MP3 montado e conferido, inclusive produções anteriores. O envio dá acesso
              ao autor desta obra, não ao público.
            </p>
            <label className="block font-bold">
              Título da versão
              <input
                required
                className={field}
                maxLength={300}
                value={editionTitle}
                onChange={(e) => setEditionTitle(e.target.value)}
              />
            </label>
            <label className="block font-bold">
              Roteiro de origem (opcional)
              <select
                className={field}
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                <option value="">Áudio anterior ou sem roteiro no portal</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.titulo}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-bold">
              MP3 (até 25 MB)
              <input
                ref={fileInput}
                className={field}
                type="file"
                required
                accept=".mp3,audio/mpeg"
                onChange={(e) => {
                  uploadKey.current = ''
                  setFile(e.target.files?.[0] ?? null)
                }}
              />
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                required
                checked={editionRights}
                onChange={(e) => setEditionRights(e.target.checked)}
              />{' '}
              Confirmo os direitos de uso e de compartilhamento com o autor.
            </label>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                required
                checked={reviewed}
                onChange={(e) => setReviewed(e.target.checked)}
              />{' '}
              Conferi fidelidade textual, naturalidade, expressividade e continuidade.
            </label>
            <button disabled={busy || loading || !file} className={btn}>
              Enviar versão ao autor
            </button>
          </form>
        </div>
      )}
      <div className="space-y-4 border-t-2 border-[#141414] pt-4">
        <h3 className="text-xl font-extrabold">Versões de áudio</h3>
        {!loading && !error && !editions.length && <p>Nenhuma versão de áudio disponível.</p>}
        {editions.map((item) => (
          <article className="space-y-3 rounded border-2 border-[#141414] p-3" key={item.id}>
            <h4 className="font-extrabold">{item.titulo}</h4>
            <p className="text-sm font-bold">
              {labels[item.status] ?? item.status} · {dataBR(item.created)}
            </p>
            <AudioSeguro item={item} />
            {item.comentario_autor && (
              <p className="whitespace-pre-wrap">Comentário do autor: {item.comentario_autor}</p>
            )}
            {!editorial && !ehEditor() && item.status === 'aguardando_autor' && (
              <Responder item={item} recarregar={load} />
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
