# Деплой на Vercel — пошаговая инструкция

## Шаг 1 — GitHub (бесплатно)

1. Открой **github.com** и зарегистрируйся (если нет аккаунта)
2. Нажми **"New repository"** (зелёная кнопка)
3. Имя: `burji-erp`
4. Нажми **"Create repository"**

## Шаг 2 — Загрузи код на GitHub

Открой PowerShell в папке `burji-erp`:

```powershell
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/ТВОЙ_ЛОГИН/burji-erp.git
git push -u origin main
```

(Замени `ТВОЙ_ЛОГИН` на свой логин GitHub)

## Шаг 3 — Vercel

1. Открой **vercel.com** → Sign Up → Continue with GitHub
2. Нажми **"New Project"**
3. Выбери репозиторий `burji-erp`
4. Нажми **"Deploy"**
5. Подожди 2-3 минуты

Готово! Сайт будет доступен по адресу:
`https://burji-erp.vercel.app`

## Шаг 4 — Свой домен (по желанию)

В Vercel → Settings → Domains → добавь `erp.burjibohtar.tj`
Потом настрой DNS у регистратора домена.

---

## Когда нужна реальная база данных

Сейчас данные хранятся в браузере (localStorage).
Это значит:
- На каждом устройстве свои данные
- Если очистить браузер — данные пропадут

**Для реальной работы нескольких сотрудников** нужна база данных.
Напиши мне — подключим Supabase (бесплатно, PostgreSQL).

