# Política de privacidade do Nicska

*Última atualização: 2026-12-29.*

O Nicska é um aplicativo gratuito e de código aberto (MIT) de cronômetro de tiro esportivo (shot timer). Esta política diz o que ele faz com os seus dados: **quase nada sai do seu aparelho**.

## O que o app guarda, e onde
- **Tentativas, percursos, histórico, pontuação e preferências:** só no armazenamento do aparelho (IndexedDB e `localStorage` do app).
- **Áudio das tentativas** (gravado enquanto o cronômetro escuta, para detectar o apito e os disparos) e, se você ativar o modo "Áudio + vídeo", **vídeo da tentativa**: só no aparelho, fora do backup do Android e do arquivo JSON de backup. Você pode apagá-los a qualquer momento, e a retenção por espaço e prazo (Ajustes → Retenção) apaga os antigos.
- **Apelido e avatar do atirador** (opcionais): só no aparelho.

## O que o app NÃO faz
- Não tem conta, login, anúncios, rastreadores nem análise de uso.
- **Não acessa a internet**: o aplicativo não declara a permissão `INTERNET`. Nada é enviado a servidores do Nicska (não existem).
- Não lê contatos, localização nem arquivos fora dos que você escolher abrir.

## Permissões
- **Microfone** (`RECORD_AUDIO`): ouvir o apito e os disparos durante a tentativa; o serviço em primeiro plano mantém a escuta com a tela bloqueada e mostra uma notificação enquanto isso.
- **Serviço em primeiro plano** (`FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE` e `FOREGROUND_SERVICE_MEDIA_PLAYBACK`): continuar escutando e tocar o apito com o app em segundo plano ou a tela bloqueada.
- **Câmera** (`CAMERA`): só no modo "Áudio + vídeo", quando você toca em Standby.
- **Notificações** (`POST_NOTIFICATIONS`): mostrar a notificação enquanto o cronômetro escuta. **Tela e processador acordados** (`WAKE_LOCK`) e **ajustes de áudio** (`MODIFY_AUDIO_SETTINGS`): para o apito e a escuta não falharem no meio da tentativa.
- **Vibração** (`VIBRATE`) e **sensor de movimento** (sem permissão): avisos por vibração e o recurso opcional de iniciar batendo no celular.

## Quando algo sai do aparelho
Somente quando **você** toca em compartilhar/exportar (áudio, vídeo, JSON de backup ou legenda) e escolhe o aplicativo de destino na folha do sistema; a partir daí valem as regras desse aplicativo.

## Atenção ao filmar e gravar
Ao gravar áudio ou vídeo no estande, outras pessoas podem aparecer ou ser ouvidas. Avise quem estiver por perto e respeite as regras do clube e a legislação local sobre imagem e voz.

## Crianças
O app não coleta dados de ninguém. O tema (tiro esportivo) é voltado a adultos.

## Este site
O site nicska.app não usa cookies, anúncios nem ferramentas de análise. Como qualquer servidor, o nosso registra em log o endereço IP, a data e a página pedida, para segurança e diagnóstico.

## Contato e mudanças
Dúvidas ou pedidos: <contato@nicska.app>. Problemas do app também podem ser relatados em <https://github.com/HyakoV3/nicska/issues> (sem dados pessoais). Mudanças nesta política aparecem nesta página, com a data no topo.
