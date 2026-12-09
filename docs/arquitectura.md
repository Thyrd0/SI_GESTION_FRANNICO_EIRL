# Arquitectura

```mermaid
flowchart LR
    browser["Navegador<br/>React 18 (SPA)"] -->|"HTTPS · JSON / API REST"| api["Django 5<br/>Django REST Framework"]

    subgraph cloud["Nube"]
        api -->|"ORM / SQL"| db[("PostgreSQL")]
    end
```
