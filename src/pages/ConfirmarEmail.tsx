/* Página que recebe o link do e-mail de confirmação e confirma o cadastro do autor */
import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { CORES, Destaque, LivroVoando, Seta, classeBotaoLivro } from '@/components/pop'

type Estado = 'confirmando' | 'ok' | 'erro'

/* O link do e-mail enviado em produção tem a forma /verify-email?token=CÓDIGO.
   Também são aceitos /verificar/CÓDIGO e o link padrão /_/#/auth/confirm-verification/CÓDIGO */
function lerCodigo(parametro?: string | null): string {
  if (parametro) return parametro
  const achado = window.location.hash.match(/confirm-verification\/([^/?#]+)/)
  return achado ? decodeURIComponent(achado[1]) : ''
}

const ConfirmarEmail = () => {
  const { token: tokenRota } = useParams()
  const [busca] = useSearchParams()
  const token = tokenRota || busca.get('token')
  const [estado, setEstado] = useState<Estado>('confirmando')
  const jaTentou = useRef(false)

  useEffect(() => {
    if (jaTentou.current) return
    jaTentou.current = true
    const codigo = lerCodigo(token)
    if (!codigo) {
      setEstado('erro')
      return
    }
    pb.collection('users')
      .confirmVerification(codigo)
      .then(async () => {
        // Se o autor estiver conectado neste aparelho, atualiza a sessão para refletir o e-mail confirmado
        if (pb.authStore.isValid)
          await pb
            .collection('users')
            .authRefresh()
            .catch(() => undefined)
        setEstado('ok')
      })
      .catch(() => setEstado('erro'))
  }, [token])

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-background px-5 py-16 font-pop text-[#141414]">
      <div className="relative flex max-w-md flex-col items-start gap-5">
        <LivroVoando
          esquerda={CORES.rosa}
          direita={CORES.ceu}
          className="absolute -top-16 right-0 w-20"
        />
        {estado === 'confirmando' && (
          <h1 className="text-[32px] font-extrabold leading-tight [font-stretch:85%]">
            Confirmando o seu e-mail…
          </h1>
        )}
        {estado === 'ok' && (
          <>
            <h1 className="text-[32px] font-extrabold leading-tight [font-stretch:85%]">
              <Destaque cor={CORES.amarelo} giro={-2}>
                E-mail confirmado
              </Destaque>
            </h1>
            <p className="text-[17px] leading-relaxed text-muted-foreground">
              Tudo certo com o seu cadastro. Se você começou o Raio-X em outro aparelho, volte a ele
              e toque em &ldquo;Já confirmei&rdquo;. Se preferir, continue por aqui.
            </p>
            <Link to="/raio-x" className={classeBotaoLivro()}>
              <span className="flex flex-1 items-center justify-between gap-3 pl-5 pr-4">
                Continuar para o Raio-X
                <Seta />
              </span>
            </Link>
          </>
        )}
        {estado === 'erro' && (
          <>
            <h1 className="text-[32px] font-extrabold leading-tight [font-stretch:85%]">
              Não foi possível confirmar
            </h1>
            <p className="text-[17px] leading-relaxed text-muted-foreground">
              O link pode ter expirado ou já ter sido usado. Entre no Raio-X e peça o reenvio do
              e-mail de confirmação.
            </p>
            <Link to="/raio-x" className={classeBotaoLivro()}>
              <span className="flex flex-1 items-center justify-between gap-3 pl-5 pr-4">
                Ir para o Raio-X
                <Seta />
              </span>
            </Link>
          </>
        )}
      </div>
    </main>
  )
}

export default ConfirmarEmail
