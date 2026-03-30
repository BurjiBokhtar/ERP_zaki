# Инструкция по деплою — Бурҷи Бохтар ERP

## Шаг 1 — GitHub

```powershell
git init
git add .
git commit -m "Burji ERP v1"
git branch -M main
git remote add origin https://github.com/ТВОЙлогин/burji-erp.git
git push -u origin main
```

## Шаг 2 — Supabase (база данных)

1. Открой **supabase.com** → New Project → назови `burji-erp`
2. Выбери регион: **Frankfurt** (ближайший к Таджикистану)
3. Придумай пароль базы данных → Create Project
4. Жди 2-3 минуты пока создаётся
5. Иди в **SQL Editor** → New Query
6. Скопируй содержимое файла `SUPABASE_SETUP.sql` → Run
7. Иди в **Settings → API**:
   - Скопируй `Project URL` 
   - Скопируй `anon public` key

## Шаг 3 — Vercel (хостинг)

1. Открой **vercel.com** → Sign Up with GitHub
2. **New Project** → выбери `burji-erp`
3. **Environment Variables** — добавь:
   - `NEXT_PUBLIC_SUPABASE_URL` = твой URL из шага 2
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = твой ключ из шага 2
4. Нажми **Deploy** → жди 3-5 минут
5. Получишь ссылку: `https://burji-erp.vercel.app`

## Шаг 4 — Первый запуск

При первом входе в систему данные автоматически перенесутся из браузера в базу.
После этого все сотрудники будут видеть одни и те же данные.

## Обновление кода

```powershell
git add .
git commit -m "описание изменений"
git push
```
Vercel автоматически обновит сайт за 2-3 минуты.

## Пароли для входа

| Имя | Email | Пароль | Роль |
|-----|-------|--------|------|
| Расулов А. | admin@burji.tj | admin123 | Администратор |
| Назарова Г. | nazarova@burji.tj | ofis123 | Офис |
| Усмонов Т. | usmonov@burji.tj | zavod123 | Завод |
| Раҳимов Д. | rahimov@burji.tj | anbar123 | Анбор |
| Каримӣ Р. | karimi@burji.tj | moliya123 | Молия |

**Смените пароли после первого входа!**
