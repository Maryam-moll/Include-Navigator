# Include Navigator

**Автор:** Моллаева Марьям Маратовна, М3115  
**IDE:** Visual Studio Code  
**Язык:** TypeScript

## Описание
Include Navigator — учебное расширение для Visual Studio Code, предназначенное для анализа `#include`-зависимостей в проектах на C/C++.

## Возможности
- Сканирование рабочей области и поиск директив `#include`.
- Построение дерева зависимостей в представлении **Include Navigator**.
- Разделение заголовков на:
  - локальные (`"file.h"`)
  - системные (`<vector>`)
- Отображение статусов:
  - `local (found)`
  - `system (found)`
  - `missing`
- Переход к найденному заголовку по клику.
- Базовая команда обратных включений для активного файла.

## Настройки
- `includeNavigator.includeDirs`
- `includeNavigator.fileGlobs`
- `includeNavigator.excludeGlobs`
- `includeNavigator.followSymlinks`
- `includeNavigator.maxFiles`

Пример includeDirs для MinGW-w64:
- `C:\mingw64\include`
- `C:\mingw64\include\c++\14.2.0`
- `C:\mingw64\include\c++\14.2.0\x86_64-w64-mingw32`

## Команды
- **Include Navigator: Scan Includes**
- **Include Navigator: Show Reverse Includes**

## Примечание
Проект создан в учебных целях.
