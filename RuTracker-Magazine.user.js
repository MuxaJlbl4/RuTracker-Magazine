// ==UserScript==
// @name         RuTracker Magazine
// @namespace    http://tampermonkey.net
// @version      1.1
// @description  Logo and screenshots preview for RuTracker.org search results
// @author       MuLLlaH9!
// @credit       Developed with DeepSeek and Claude Sonnet (Anthropic)
// @homepage     https://github.com/MuxaJlbl4/RuTracker-Magazine
// @icon         https://www.google.com/s2/favicons?sz=64&domain=rutracker.org
// @match        https://rutracker.org/forum/tracker.php*
// @updateURL    https://github.com/MuxaJlbl4/RuTracker-Magazine/raw/main/RuTracker-Magazine.user.js
// @downloadURL  https://github.com/MuxaJlbl4/RuTracker-Magazine/raw/main/RuTracker-Magazine.user.js
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @connect      rutracker.org
// @require      https://code.jquery.com/jquery-3.6.0.min.js
// ==/UserScript==

(function($) {
    'use strict';

    const EMOJIS = ["📔", "📕", "📗", "📘", "📙", "📓"];

    const IMAGE_WIDTH = 200;
    const IMAGE_HEIGHT = 300;

    const MAX_CONCURRENT = 4;
    const state = { activeCount: 0 };
    const queue = [];

    function enqueueTopicLoad(fn) {
        queue.push(fn);
        processQueue();
    }

    function processQueue() {
        while (state.activeCount < MAX_CONCURRENT && queue.length > 0) {
            const fn = queue.shift();
            state.activeCount++;
            fn(() => {
                state.activeCount--;
                processQueue();
            });
        }
    }

    function getRandomEmoji() {
        return EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    }

    function showEmoji($container) {
        $container.html(`<div class="emoji-placeholder">${getRandomEmoji()}</div>`);
    }

    function getImageCache() {
        return GM_getValue('imageCache', {});
    }

    function saveToImageCache(url, data) {
        const cache = getImageCache();
        cache[url] = {
            data: data,
            timestamp: Date.now()
        };
        GM_setValue('imageCache', cache);
    }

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

    function updateStyles() {
        const previewImageHeight = Math.floor(IMAGE_HEIGHT / 3);

        const css = `
            .topic-image-container {
                width: ${IMAGE_WIDTH}px;
                height: ${IMAGE_HEIGHT}px;
                float: left;
                margin-right: 10px;
                display: flex;
                align-items: center;
                justify-content: center;
            }
            .topic-image {
                width: ${IMAGE_WIDTH}px;
                height: ${IMAGE_HEIGHT}px;
                object-fit: contain;
            }
            .emoji-placeholder {
                font-size: ${Math.min(IMAGE_WIDTH, IMAGE_HEIGHT) * 0.6}px;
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
                min-height: ${IMAGE_HEIGHT}px;
            }
        `;

        $('#rutracker-magazine-styles').remove();
        $('<style id="rutracker-magazine-styles">').text(css).appendTo('head');
    }

    $(document).ready(function() {
        cleanupOldCache();
        updateStyles();
        processAllRows();
    });

    function processAllRows() {
        const $rows = $('tbody tr.hl-tr');

        $rows.each(function() {
            const $row = $(this);
            const $topicCell = $row.find('.t-title-col');

            const $contentContainer = $('<div class="topic-content-container"></div>');
            $topicCell.children().appendTo($contentContainer);

            const $imageContainer = $('<div class="topic-image-container"></div>');
            $topicCell.prepend($imageContainer);
            $imageContainer.after($contentContainer);

            showEmoji($imageContainer);

            const topicLink = $row.find('a.tLink').attr('href');

            if (topicLink) {
                enqueueTopicLoad((done) => loadTopicImage(topicLink, $imageContainer, $contentContainer, done));
            }
        });
    }

    function loadTopicImage(topicLink, $imageContainer, $contentContainer, done) {
        const fullUrl = 'https://rutracker.org/forum/' + topicLink;

        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        iframe.sandbox = 'allow-same-origin';
        iframe.src = fullUrl;

        iframe.onload = function() {
            try {
                const doc = iframe.contentDocument;
                const imageData = collectImageData(doc);

                if (imageData.main.length > 0) {
                    loadAndDisplayImage(imageData.main[0], $imageContainer);
                }
                if (imageData.preview.length > 0) {
                    createPreviewStrip($contentContainer, imageData.preview);
                }
            } catch (error) {
                console.error('Error parsing topic page:', error);
            } finally {
                iframe.remove();
                done();
            }
        };

        iframe.onerror = function() {
            iframe.remove();
            done();
        };

        document.body.appendChild(iframe);
    }

    function collectImageData(doc) {
        const $doc = $(doc);
        const mainImageUrls = [];
        const previewImageUrls = [];

        $doc.find('var.postImg[title]').each(function() {
            if (!$(this).closest('.sp-body').length) {
                const url = $(this).attr('title');
                if (url && isValidImageUrl(url)) {
                    mainImageUrls.push(url);
                }
            }
        });

        $doc.find('.sp-body').each(function() {
            const $spBody = $(this);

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

            $spBody.find('a.postLink[href]').each(function() {
                const $link = $(this);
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
            preview: previewImageUrls.slice(0, 20)
        };
    }

    function isValidImageUrl(url) {
        return url && (url.match(/\.(jpg|jpeg|png|gif|bmp|webp)$/i));
    }

    function createPreviewStrip($contentContainer, previewData) {
        const $previewStrip = $('<div class="preview-strip"></div>');

        previewData.forEach((item) => {
            const img = document.createElement('img');
            img.className = 'preview-image';
            img.src = item.url;
            img.alt = 'Preview';
            img.title = `Source: ${item.source}`;

            img.addEventListener('click', function() {
                const urlToOpen = (item.source === 'title' && item.href) ? item.href : item.url;
                window.open(urlToOpen, '_blank');
            });

            $previewStrip.append(img);
        });

        $contentContainer.append($previewStrip);
    }

    function loadAndDisplayImage(url, $imageContainer) {
        const cache = getImageCache();
        const cached = cache[url];

        if (cached && (Date.now() - cached.timestamp < 7 * 24 * 60 * 60 * 1000)) {
            const img = new Image();
            img.onload = function() {
                if (!document.body.contains($imageContainer[0])) {
                    return;
                }
                img.className = 'topic-image';
                $imageContainer.empty().append(img);
            };
            img.src = cached.data;
            return;
        }

        GM_xmlhttpRequest({
            method: 'HEAD',
            url: url,
            onload: function(response) {
                const contentLength = response.responseHeaders.match(/Content-Length:\s*(\d+)/i);
                const fileSize = contentLength ? parseInt(contentLength[1]) : 0;

                if (fileSize < 10 * 1024) {
                    return;
                }

                const img = new Image();
                img.onload = function() {
                    if (!document.body.contains($imageContainer[0])) {
                        return;
                    }
                    img.className = 'topic-image';
                    $imageContainer.empty().append(img);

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
                img.onerror = function() {};
                img.src = url;
            },
            onerror: function() {
                const img = new Image();
                img.onload = function() {
                    if (!document.body.contains($imageContainer[0])) {
                        return;
                    }
                    img.className = 'topic-image';
                    $imageContainer.empty().append(img);
                };
                img.onerror = function() {};
                img.src = url;
            },
            timeout: 5000
        });
    }
})(window.jQuery);