# SwaraFlow is a static page: no backend, no build step, no API key.
# The image is therefore just a web server with the files in it.
#
#   docker compose up
#
# then open http://localhost:8000
#
# Chrome treats localhost as a secure origin, so the microphone works here
# exactly as it does over https.

FROM nginx:alpine

LABEL org.opencontainers.image.title="SwaraFlow"
LABEL org.opencontainers.image.description="Voice register for Indian college teachers"
LABEL org.opencontainers.image.licenses="MIT"

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html /usr/share/nginx/html/
COPY sw.js /usr/share/nginx/html/
COPY css/ /usr/share/nginx/html/css/
COPY js/ /usr/share/nginx/html/js/

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -q --spider http://localhost/ || exit 1
