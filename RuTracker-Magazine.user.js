// ==UserScript==
// @name         RuTracker Magazine
// @namespace    http://tampermonkey.net
// @version      1.0
// @description  Изображения и скриншоты раздач в поисковой выдаче rutracker.org
// @author       MuLLlaH9!
// @homepage     https://github.com/MuxaJlbl4/RuTracker-Magazine
// @icon         https://www.google.com/s2/favicons?sz=64&domain=rutracker.org
// @match        https://rutracker.org/forum/tracker.php*
// @updateURL    https://github.com/MuxaJlbl4/RuTracker-Magazine/raw/main/RuTracker-Magazine.user.js
// @downloadURL  https://github.com/MuxaJlbl4/RuTracker-Magazine/raw/main/RuTracker-Magazine.user.js
// @source       https://chat.deepseek.com
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @connect      rutracker.org
// @require      https://code.jquery.com/jquery-3.6.0.min.js
// ==/UserScript==

(function($) {
    'use strict';

    // Строка с эмодзи
    const EMOJIS = ["📔", "📕", "📗", "📘", "📙", "📓"];

    // Настройки по умолчанию
    const DEFAULT_SETTINGS = {
        imageWidth: 200,
        imageHeight: 300
    };

    // Получить случайный эмодзи
    function getRandomEmoji() {
        return EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    }

    // Показать эмодзи в ячейке
    function showEmoji($container) {
        $container.html(`<div class="emoji-placeholder">${getRandomEmoji()}</div>`);
    }

    // Получить настройки
    function getSettings() {
        const saved = GM_getValue('rutrackerMagazineSettings');
        return {...DEFAULT_SETTINGS, ...saved};
    }

    // Сохранить настройки
    function saveSettings(settings) {
        GM_setValue('rutrackerMagazineSettings', settings);
        updateStyles(settings);
    }

    // Получить кеш изображений
    function getImageCache() {
        return GM_getValue('imageCache', {});
    }

    // Сохранить изображение в кеш
    function saveToImageCache(url, data) {
        const cache = getImageCache();
        cache[url] = {
            data: data,
            timestamp: Date.now()
        };
        GM_setValue('imageCache', cache);
    }

    // Очистить старый кеш (старше 7 дней)
    function cleanupOldCache() {
        const cache = getImageCache();
        const now = Date.now();
        const weekAgo = now - (7 * 24 * 60 * 60 * 1000);

        let changed = false;
        for (const url in cache) {
            if (cache[url].timestamp < weekAgo) {
                delete cache[url];
                changed = true;
            }
        }

        if (changed) {
            GM_setValue('imageCache', cache);
        }
    }

    // Создать интерфейс настроек
    function createSettingsPanel() {
        const settings = getSettings();

        const panel = $(`
            <div id="rutracker-settings-panel" style="
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: white;
                border: 2px solid #ccc;
                border-radius: 8px;
                padding: 15px;
                z-index: 10000;
                box-shadow: 0 4px 12px rgba(0,0,0,0.3);
                font-family: Arial, sans-serif;
                font-size: 12px;
                min-width: 250px;
            ">
                <div style="font-weight: bold; margin-bottom: 10px; text-align: center;">
                    Настройки изображений
                </div>
                <div style="margin-bottom: 8px;">
                    <label>Ширина: <span id="width-value">${settings.imageWidth}</span>px</label>
                    <input type="range" id="width-slider" min="50" max="500" value="${settings.imageWidth}" style="width: 100%;">
                </div>
                <div style="margin-bottom: 10px;">
                    <label>Высота: <span id="height-value">${settings.imageHeight}</span>px</label>
                    <input type="range" id="height-slider" min="80" max="800" value="${settings.imageHeight}" style="width: 100%;">
                </div>
                <div style="display: flex; gap: 5px; margin-bottom: 10px;">
                    <button id="apply-settings" style="
                        flex: 1;
                        padding: 5px;
                        background: #4CAF50;
                        color: white;
                        border: none;
                        border-radius: 4px;
                        cursor: pointer;
                    ">Применить</button>
                    <button id="reset-settings" style="
                        flex: 1;
                        padding: 5px;
                        background: #f44336;
                        color: white;
                        border: none;
                        border-radius: 4px;
                        cursor: pointer;
                    ">Сбросить</button>
                </div>
                <div style="text-align: center;">
                    <button id="close-settings" style="
                        background: none;
                        border: none;
                        color: #777;
                        cursor: pointer;
                        font-size: 10px;
                        text-decoration: underline;
                    ">Закрыть</button>
                </div>
            </div>
        `);

        // Обработчики для слайдеров
        panel.find('#width-slider').on('input', function() {
            panel.find('#width-value').text(this.value);
        });

        panel.find('#height-slider').on('input', function() {
            panel.find('#height-value').text(this.value);
        });

        // Применить настройки
        panel.find('#apply-settings').on('click', function() {
            const newSettings = {
                imageWidth: parseInt(panel.find('#width-slider').val()),
                imageHeight: parseInt(panel.find('#height-slider').val())
            };
            saveSettings(newSettings);
            panel.remove();
        });

        // Сбросить настройки
        panel.find('#reset-settings').on('click', function() {
            if (confirm('Сбросить настройки к значениям по умолчанию?')) {
                saveSettings(DEFAULT_SETTINGS);
                panel.remove();
            }
        });

        // Закрыть панель
        panel.find('#close-settings').on('click', function() {
            panel.remove();
        });

        // Закрыть при клике вне панели
        $(document).on('click.rutrackerSettings', function(e) {
            if ($(e.target).closest('#rutracker-settings-panel').length === 0) {
                panel.remove();
                $(document).off('click.rutrackerSettings');
            }
        });

        return panel;
    }

    // Открыть настройки через меню Tampermonkey
    function openSettings() {
        if ($('#rutracker-settings-panel').length === 0) {
            $('body').append(createSettingsPanel());
        }
    }

    // Обновить стили
    function updateStyles(settings) {
        const previewImageHeight = Math.floor((settings.imageHeight) / 3);

        const css = `
            .topic-image-container {
                width: ${settings.imageWidth}px;
                height: ${settings.imageHeight}px;
                float: left;
                margin-right: 10px;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .topic-image {
                width: ${settings.imageWidth}px;
                height: ${settings.imageHeight}px;
                object-fit: contain;
            }
            .emoji-placeholder {
                font-size: ${Math.min(settings.imageWidth, settings.imageHeight) * 0.6}px;
                display: flex;
                align-items: center;
                justify-content: center;
                width: 100%;
                height: 100%;
                background: transparent !important;
                line-height: 1;
            }
            .t-title-col {
                position: relative;
            }
            .preview-strip {
                clear: both;
                margin-top: 8px;
                padding-top: 8px;
                border-top: 1px solid #eee;
                display: flex;
                flex-wrap: wrap;
                gap: 5px;
                max-height: ${2 * previewImageHeight + 15}px;
                overflow-x: auto;
                overflow-y: hidden;
                scrollbar-width: thin;
                scrollbar-color: #ccc transparent;
            }
            .preview-strip::-webkit-scrollbar {
                height: 6px;
            }
            .preview-strip::-webkit-scrollbar-track {
                background: transparent;
            }
            .preview-strip::-webkit-scrollbar-thumb {
                background-color: #ccc;
                border-radius: 3px;
            }
            .preview-image {
                height: ${previewImageHeight}px;
                width: auto;
                max-width: none;
                object-fit: contain;
                border: 1px solid #ddd;
                cursor: pointer;
                flex-shrink: 0;
            }
            .preview-image:hover {
                border-color: #999;
                transform: scale(1.05);
            }
            .topic-content-container {
                overflow: hidden;
                min-height: ${settings.imageHeight}px;
            }
        `;

        $('#rutracker-magazine-styles').remove();
        $('<style id="rutracker-magazine-styles">').text(css).appendTo('head');
    }

    // Ждем загрузки страницы
    $(document).ready(function() {
        const settings = getSettings();

        // Очищаем старый кеш при запуске
        cleanupOldCache();

        // Регистрируем команду меню Tampermonkey
        GM_registerMenuCommand('Настройки изображений', openSettings);

        // Добавляем стили
        updateStyles(settings);

        // Обрабатываем все строки результатов
        processAllRows();
    });

    function processAllRows() {
        // Находим все строки с результатами
        const $rows = $('tbody tr.hl-tr');

        $rows.each(function() {
            const $row = $(this);
            const $topicCell = $row.find('.t-title-col');

            // Создаем контейнер для содержимого справа от изображения
            const $contentContainer = $('<div class="topic-content-container"></div>');

            // Перемещаем существующее содержимое ячейки в контейнер
            $topicCell.children().appendTo($contentContainer);

            // Создаем контейнер для изображения и добавляем его в начало ячейки
            const $imageContainer = $('<div class="topic-image-container"></div>');
            $topicCell.prepend($imageContainer);

            // Добавляем контейнер с содержимым после изображения
            $imageContainer.after($contentContainer);

            // Показываем эмодзи
            showEmoji($imageContainer);

            // Получаем ссылку на страницу темы
            const topicLink = $row.find('a.tLink').attr('href');

            if (topicLink) {
                // Загружаем изображение для этой темы
                loadTopicImage(topicLink, $imageContainer, $contentContainer);
            }
        });
    }

    function loadTopicImage(topicLink, $imageContainer, $contentContainer) {
        const fullUrl = 'https://rutracker.org/forum/' + topicLink;

        GM_xmlhttpRequest({
            method: 'GET',
            url: fullUrl,
            onload: function(response) {
                try {
                    // Парсим HTML ответа
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(response.responseText, 'text/html');

                    // Ищем все возможные изображения на странице
                    const imageData = collectImageData(doc);

                    if (imageData.main.length === 0) {
                        return;
                    }

                    // Загружаем основное изображение с проверкой кеша
                    loadAndDisplayImage(imageData.main[0], $imageContainer);

                    // Если есть превью-скриншоты, создаем ленту
                    if (imageData.preview.length > 0) {
                        createPreviewStrip($contentContainer, imageData.preview);
                    }

                } catch (error) {
                    console.error('Error parsing topic page:', error);
                }
            },
            onerror: function(error) {
                console.error('Error loading topic page:', error);
            },
            timeout: 15000
        });
    }

    // Собираем изображения: основные и превью из спойлеров
    function collectImageData(doc) {
        const $doc = $(doc);
        const mainImageUrls = [];
        const previewImageUrls = [];

        // Основные изображения (не из спойлеров)
        $doc.find('var.postImg[title]').each(function() {
            // Проверяем, что изображение не находится внутри спойлера
            if (!$(this).closest('.sp-body').length) {
                const url = $(this).attr('title');
                if (url && isValidImageUrl(url)) {
                    mainImageUrls.push(url);
                }
            }
        });

        // Превью-изображения из спойлеров
        $doc.find('.sp-body').each(function() {
            const $spBody = $(this);

            // Ищем изображения в спойлере с сохранением информации о родительской ссылке
            $spBody.find('var.postImg[title]').each(function() {
                const $var = $(this);
                const url = $var.attr('title');
                const $parentLink = $var.closest('a.postLink');
                const hrefUrl = $parentLink.length ? $parentLink.attr('href') : null;

                if (url && isValidImageUrl(url)) {
                    previewImageUrls.push({
                        url: url,
                        source: 'title',
                        href: hrefUrl
                    });
                }
            });

            // Если в title нет изображений, ищем в href родительских ссылок
            $spBody.find('a.postLink[href]').each(function() {
                const $link = $(this);
                // Проверяем, что у этой ссылки нет дочернего var с title
                if ($link.find('var.postImg[title]').length === 0) {
                    const url = $link.attr('href');
                    if (url && isValidImageUrl(url)) {
                        previewImageUrls.push({
                            url: url,
                            source: 'href',
                            href: url
                        });
                    }
                }
            });
        });

        return {
            main: mainImageUrls,
            preview: previewImageUrls.slice(0, 20) // Ограничиваем количество превью
        };
    }

    function isValidImageUrl(url) {
        return url && (url.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/i));
    }

    // Создаем ленту превью-скриншотов
    function createPreviewStrip($contentContainer, previewData) {
        const $previewStrip = $('<div class="preview-strip"></div>');

        // Добавляем все превью в ленту
        previewData.forEach((item, index) => {
            const img = document.createElement('img');
            img.className = 'preview-image';
            img.src = item.url;
            img.alt = 'Preview';
            img.title = `Source: ${item.source}`;

            // Обработчик клика с учетом источника изображения
            img.addEventListener('click', function() {
                // Если изображение из title и есть href - открываем href, иначе открываем само изображение
                const urlToOpen = (item.source === 'title' && item.href) ? item.href : item.url;
                window.open(urlToOpen, '_blank');
            });

            $previewStrip.append(img);
        });

        // Добавляем ленту после всего содержимого контейнера
        $contentContainer.append($previewStrip);
    }

    function loadAndDisplayImage(url, $imageContainer) {
        // Проверяем кеш перед загрузкой
        const cache = getImageCache();
        const cached = cache[url];

        if (cached && (Date.now() - cached.timestamp < 7 * 24 * 60 * 60 * 1000)) {
            // Используем кешированное изображение
            const img = new Image();
            img.onload = function() {
                $imageContainer.html(img);
                img.className = 'topic-image';
            };
            img.src = cached.data;
            return;
        }

        // Если в кеше нет, загружаем как раньше
        // Сначала проверяем размер файла через HEAD запрос
        GM_xmlhttpRequest({
            method: 'HEAD',
            url: url,
            onload: function(response) {
                const contentLength = response.responseHeaders.match(/Content-Length:\s*(\d+)/i);
                const fileSize = contentLength ? parseInt(contentLength[1]) : 0;

                // Если размер меньше 10 КБ, оставляем эмодзи
                if (fileSize < 10 * 1024) {
                    return;
                }

                // Загружаем изображение
                const img = new Image();
                img.onload = function() {
                    $imageContainer.html(img);
                    img.className = 'topic-image';

                    // Сохраняем в кеш
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    ctx.drawImage(img, 0, 0);

                    try {
                        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
                        saveToImageCache(url, dataUrl);
                    } catch (e) {
                        console.warn('Cannot cache image due to CORS restrictions:', e);
                    }
                };
                img.onerror = function() {
                    // В случае ошибки оставляем эмодзи
                };
                img.src = url;
            },
            onerror: function() {
                // Если не удалось получить размер, все равно пытаемся загрузить изображение
                const img = new Image();
                img.onload = function() {
                    $imageContainer.html(img);
                    img.className = 'topic-image';
                };
                img.onerror = function() {
                    // В случае ошибки оставляем эмодзи
                };
                img.src = url;
            },
            timeout: 5000
        });
    }
})(window.jQuery);