# ODDT

Stránka na telefon, která odkaz sdílený z Instagramu zařadí do fronty v soukromém repozitáři. Bez klíče k němu nic neukáže ani neudělá.

- Bez knihoven, bez sledování a bez vlastního serveru. Mluví jen s `api.github.com`.
- Sdílený odkaz zpracuje telefon sám (`sw.js`), na server stránky nedorazí.
- Klíč i neodeslané odkazy zůstávají v prohlížeči.

## Úpravy

```bash
npm ci
npm run verze      # po každé změně stránky, jinak ji telefon nestáhne
npm test
npm run prohlizec  # běžné použití v Chromu s napodobeným GitHubem
npm run poruchy    # výpadky, ztracené odpovědi, vypršelý klíč
```

Stránku ukáže `node testy/server.js` na <http://localhost:8795/oddt-app/>. Po odeslání na `main` ji GitHub zveřejní sám. Telefon novou verzi stáhne na pozadí a ukáže při dalším otevření.
