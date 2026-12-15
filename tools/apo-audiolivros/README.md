# Ponte Windows — APO Audiolivros (NÃO EXECUTAR nesta homologação)

Condição absoluta do usuário: **estes scripts NÃO devem ser executados** na
homologação do Preview. Ficam aqui apenas como o artefato da PR (ponte para
operar o fluxo a partir de uma máquina Windows, quando o ambiente de
produção tiver a fase de áudio ativada).

Protocolo previsto (documentação da PR, não executada aqui):

1. `01_gerar_roteiro.ps1` — lê o texto da obra (via API autenticada do
   editor), chama a rota de criação de roteiro e grava o JSON localmente.
2. `02_enviar_entrega.ps1` — envia o MP3 (≤25 MB, audio/mpeg) como entrega
   `aguardando_autor`, com os flags de direitos e revisão confirmados.
3. `03_conferir_resposta.ps1` — consulta o status da entrega após a
   resposta do autor (aprovada / ajustes_pedidos + comentário).

Nenhum destes passos roda rede de narração: a geração de áudio real
(ElevenLabs) é fase posterior, com chave e limite de gasto próprios.
