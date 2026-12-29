# A imagem do site (nicska.app). O contexto é a raiz do repositório: a site/ já vem gerada por tools/gerar-site.py.
FROM nginx:alpine
COPY deploy/site/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/site/seguranca.conf /etc/nginx/seguranca.conf
COPY site/ /usr/share/nginx/html/
EXPOSE 80
