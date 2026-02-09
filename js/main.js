document.addEventListener('DOMContentLoaded', () => {
    
    // --- CONFIGURACIÓN ---
    const urlPDF = 'img/diario_hoy.pdf'; 

    let pdfDoc = null,
        pageNum = 1,
        pageRendering = false,
        pageNumPending = null,
        canvas = document.getElementById('the-canvas'),
        ctx = canvas ? canvas.getContext('2d') : null;

    // Variables de control de Zoom
    let currentScale = 1.0;
    let isAutoFit = true; // Empieza en modo "Ver página completa"

    // ==========================================
    // 1. MOTOR DE RENDERIZADO (PROPORCIONAL Y HD)
    // ==========================================
    function renderizarEnCanvas(page, canvasTarget, escala) {
        const ctxTarget = canvasTarget.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        
        // Obtenemos las dimensiones con la escala solicitada
        const viewport = page.getViewport({ scale: escala });

        // 1. Ajustamos el tamaño FÍSICO del canvas (DPR para nitidez)
        canvasTarget.width = Math.floor(viewport.width * dpr);
        canvasTarget.height = Math.floor(viewport.height * dpr);

        // 2. Ajustamos el tamaño VISUAL (CSS) EXACTO
        // IMPORTANTE: Definimos alto y ancho explícitos para evitar deformación
        canvasTarget.style.width = Math.floor(viewport.width) + "px";
        canvasTarget.style.height = Math.floor(viewport.height) + "px";

        // 3. Renderizamos
        const renderContext = {
            canvasContext: ctxTarget,
            viewport: viewport,
            transform: [dpr, 0, 0, dpr, 0, 0], 
            background: 'rgba(255, 255, 255, 1)' 
        };
        
        return page.render(renderContext).promise;
    }

    // ==========================================
    // 2. CARGA INICIAL
    // ==========================================
    if (typeof pdfjsLib !== 'undefined') {
        pdfjsLib.getDocument(urlPDF).promise.then(function(pdfDoc_) {
            pdfDoc = pdfDoc_;
            
            const pageCountElement = document.getElementById('page-count');
            if(pageCountElement) pageCountElement.textContent = pdfDoc.numPages;

            // --- PORTADA MINIATURA (HERO) ---
            pdfDoc.getPage(1).then(function(page) {
                const canvasHero = document.getElementById('pdf-render');
                const container = document.querySelector('.paper-preview');
                
                if (container && canvasHero) {
                    const containerWidth = container.clientWidth;
                    const viewportBase = page.getViewport({scale: 1});
                    // Calculamos la escala para que llene el ancho del contenedor 3D
                    const escalaPerfecta = containerWidth / viewportBase.width;

                    renderizarEnCanvas(page, canvasHero, escalaPerfecta).then(() => {
                        const loader = document.getElementById('pdf-loading');
                        if(loader) loader.style.display = 'none';
                        canvasHero.style.display = 'block';
                    });
                }
            });

        }).catch(function(error) {
            console.error('Error al cargar PDF:', error);
            const loader = document.getElementById('pdf-loading');
            if(loader) loader.innerHTML = 'Error.';
        });
    }

    // ==========================================
    // 3. VISOR DE LECTURA (AJUSTE "FIT PAGE")
    // ==========================================
    function renderPage(num) {
        pageRendering = true;
        
        pdfDoc.getPage(num).then(function(page) {
            
            // Si estamos en modo AUTO, calculamos la escala para ver LA HOJA ENTERA
            if (isAutoFit) {
                const container = document.querySelector('.pdf-container');
                
                // Espacio disponible (restamos márgenes)
                const disponibleAncho = container.clientWidth - 40;
                const disponibleAlto = container.clientHeight - 40;
                
                const viewportBase = page.getViewport({scale: 1});

                // Calculamos dos escalas: para que quepa a lo ancho y a lo alto
                const scaleX = disponibleAncho / viewportBase.width;
                const scaleY = disponibleAlto / viewportBase.height;

                // Elegimos la MENOR de las dos. 
                // Esto garantiza que la hoja quepa entera en la pantalla sin scroll.
                currentScale = Math.min(scaleX, scaleY);
            }

            renderizarEnCanvas(page, canvas, currentScale).then(function() {
                pageRendering = false;
                if (pageNumPending !== null) {
                    renderPage(pageNumPending);
                    pageNumPending = null;
                }
            });
        });

        document.getElementById('page-num').textContent = num;
    }

    function queueRenderPage(num) {
        if (pageRendering) {
            pageNumPending = num;
        } else {
            renderPage(num);
        }
    }

    // --- ZOOM MANUAL (+/-) ---
    const zoomInBtn = document.getElementById('zoom-in');
    const zoomOutBtn = document.getElementById('zoom-out');

    if(zoomInBtn) {
        zoomInBtn.addEventListener('click', () => {
            isAutoFit = false; // Desactivamos ajuste automático
            currentScale += 0.2; // Aumentamos la escala proporcionalmente
            renderPage(pageNum);
        });
    }

    if(zoomOutBtn) {
        zoomOutBtn.addEventListener('click', () => {
            isAutoFit = false;
            if(currentScale > 0.4) {
                currentScale -= 0.2; // Disminuimos proporcionalmente
                renderPage(pageNum);
            }
        });
    }

    // Evento Resize
    window.addEventListener('resize', () => {
        if(document.getElementById('pdf-viewer-modal').classList.contains('active')) {
            if (isAutoFit) {
                clearTimeout(window.resizeTimer);
                window.resizeTimer = setTimeout(() => {
                    if(!pageRendering) renderPage(pageNum);
                }, 200);
            }
        }
    });

    // Paginación
    const prevBtn = document.getElementById('prev-page');
    const nextBtn = document.getElementById('next-page');

    if(prevBtn) prevBtn.addEventListener('click', () => {
        if (pageNum <= 1) return;
        pageNum--;
        queueRenderPage(pageNum);
    });

    if(nextBtn) nextBtn.addEventListener('click', () => {
        if (pageNum >= pdfDoc.numPages) return;
        pageNum++;
        queueRenderPage(pageNum);
    });
    
    const downloadLink = document.getElementById('download-link');
    if(downloadLink) downloadLink.href = urlPDF;

    // Funciones Globales
    window.abrirVisorPDF = function(e) {
        if(e) e.preventDefault();
        if(!pdfDoc) return;
        
        isAutoFit = true; // Siempre abrir viendo la hoja completa
        const modal = document.getElementById('pdf-viewer-modal');
        modal.classList.add('active');
        document.body.style.overflow = 'hidden'; 
        
        // Timeout para que el navegador calcule bien el tamaño del contenedor
        setTimeout(() => { renderPage(pageNum); }, 100);
    };

    window.cerrarVisorPDF = function() {
        const modal = document.getElementById('pdf-viewer-modal');
        modal.classList.remove('active');
        document.body.style.overflow = 'auto'; 
    };

    document.addEventListener('keydown', (e) => {
        if (e.key === "Escape") window.cerrarVisorPDF();
    });

    // UI Extra
    const hamburger = document.getElementById('hamburger');
    const navMenu = document.getElementById('nav-menu');
    if(hamburger) {
        hamburger.addEventListener('click', () => {
            navMenu.classList.toggle('active');
            const icon = hamburger.querySelector('i');
            icon.classList.toggle('fa-bars');
            icon.classList.toggle('fa-xmark');
        });
    }

    const tickerContainer = document.getElementById('ticker-content');
    if(tickerContainer) {
        const data = [{ m: "Dólar", v: "$37.55" }, { m: "Euro", v: "$43.25" }, { m: "Real", v: "$6.90" }, { m: "UI", v: "$5.89" }];
        let html = '';
        [...data, ...data].forEach(d => html += `<div class="ticker-item">${d.m}: <strong>${d.v}</strong></div>`);
        tickerContainer.innerHTML = html;
    }
});

// ==========================================
    // 6. GESTOR DE COTIZACIONES (SIMULADOR DE MERCADO)
    // ==========================================
    
    // Configuración Inicial (Valores base aproximados de Uruguay)
    let mercado = [
        { id: 'USD', nombre: 'Dólar', bandera: '🇺🇸', compra: 38.45, venta: 40.95 },
        { id: 'EUR', nombre: 'Euro', bandera: '🇪🇺', compra: 41.20, venta: 45.10 },
        { id: 'ARS', nombre: 'Argentino', bandera: '🇦🇷', compra: 0.05, venta: 0.25 },
        { id: 'BRL', nombre: 'Real', bandera: '🇧🇷', compra: 6.80, venta: 7.95 },
        { id: 'UI', nombre: 'UI', bandera: '🇺🇾', compra: 5.8922, venta: 5.8922 } // La UI no varía tanto
    ];

    function actualizarTicker() {
        const contenedor = document.getElementById('ticker-content');
        if (!contenedor) return;

        let html = '';

        // Duplicamos el array varias veces para llenar la cinta infinita
        const datosParaMostrar = [...mercado, ...mercado, ...mercado];

        datosParaMostrar.forEach(moneda => {
            // SIMULACIÓN: Variación aleatoria pequeña para efecto "En Vivo"
            // (Tu socio quitará esto cuando conecte la API real)
            const variacion = (Math.random() - 0.5) * 0.02; // Sube o baja 1 o 2 centésimos
            
            // Solo variamos si no es la UI
            if(moneda.id !== 'UI') {
                moneda.compra += variacion;
                moneda.venta += variacion;
            }

            // Formatear flechas de tendencia
            const flecha = variacion > 0 ? '▲' : (variacion < 0 ? '▼' : '=');
            const claseColor = variacion > 0 ? 'trend-up' : (variacion < 0 ? 'trend-down' : 'trend-equal');

            html += `
                <div class="ticker-item">
                    <span class="moneda-flag">${moneda.bandera}</span>
                    <span class="moneda-name">${moneda.id}</span>
                    
                    <div class="valor-box">
                        <span>COMPRA</span>
                        <span class="valor-num">${moneda.compra.toFixed(2)}</span>
                    </div>
                    <div style="width:1px; height:20px; background:#444; margin:0 10px;"></div>
                    <div class="valor-box">
                        <span>VENTA</span>
                        <span class="valor-num">${moneda.venta.toFixed(2)} <span class="${claseColor}">${flecha}</span></span>
                    </div>
                </div>
            `;
        });

        contenedor.innerHTML = html;
    }

    // Iniciar el ticker
    actualizarTicker();

    // Actualizar precios cada 5 segundos (Efecto "Live")
    setInterval(actualizarTicker, 5000);

    // ==========================================
    // 7. LÓGICA DE HEMEROTECA (BUSCADOR DE FECHAS)
    // ==========================================
    
    const searchBtn = document.querySelector('.search-container .btn-primary');
    const dateInput = document.querySelector('.search-container .search-input');
    const resultsContainer = document.getElementById('resultados-busqueda');

    if(searchBtn && dateInput && resultsContainer) {
        
        searchBtn.addEventListener('click', () => {
            // 1. Obtener la fecha del input
            const fechaSeleccionada = dateInput.value;

            // Validación: Si está vacío, avisar
            if(!fechaSeleccionada) {
                alert("Por favor, seleccione una fecha en el calendario.");
                return;
            }

            // 2. Mostrar estado de "Cargando"
            // Ocultamos la imagen decorativa temporalmente o mostramos resultados debajo
            resultsContainer.style.display = 'block';
            resultsContainer.innerHTML = `
                <div style="text-align: center; padding: 40px;">
                    <i class="fa-solid fa-circle-notch fa-spin" style="font-size: 40px; color: var(--rojo-marca);"></i>
                    <p style="margin-top: 15px; color: #666; font-weight: 600;">Buscando edición del ${fechaSeleccionada}...</p>
                </div>
            `;

            // Desplazamiento suave hacia los resultados
            resultsContainer.scrollIntoView({ behavior: 'smooth' });

            // 3. SIMULACIÓN DE BACKEND (Esto lo cambiará tu socio por una llamada real)
            setTimeout(() => {
                // Aquí simulamos que encontramos el archivo
                // Tu socio deberá reemplazar esta URL por la real que venga de la base de datos
                const simulacionPDF = "img/diario_hoy.pdf"; 

                resultsContainer.innerHTML = `
                    <div style="max-width: 800px; margin: 0 auto; animation: fadeIn 0.5s ease;">
                        <h3 style="margin-bottom: 20px; font-weight: 800; border-left: 4px solid var(--rojo-marca); padding-left: 15px;">
                            Resultado Encontrado
                        </h3>
                        
                        <div class="edicion-card" style="display: flex; background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.08); border: 1px solid #eee;">
                            
                            <div style="background: #f8f9fa; width: 120px; display: flex; align-items: center; justify-content: center; border-right: 1px solid #eee;">
                                <i class="fa-regular fa-file-pdf" style="font-size: 40px; color: var(--rojo-marca);"></i>
                            </div>
                            
                            <div style="padding: 25px; flex-grow: 1;">
                                <div style="display: flex; justify-content: space-between; align-items: start; flex-wrap: wrap; gap: 10px;">
                                    <div>
                                        <h4 style="font-size: 20px; font-weight: 800; margin-bottom: 5px; color: #222;">Edición Oficial</h4>
                                        <p style="color: #666; font-size: 14px; margin-bottom: 5px;">
                                            <i class="fa-regular fa-calendar"></i> Fecha: <strong>${fechaSeleccionada}</strong>
                                        </p>
                                        <p style="color: #666; font-size: 14px;">
                                            <i class="fa-solid fa-database"></i> Estado: <span style="color: green; font-weight: 700;">Disponible</span>
                                        </p>
                                    </div>

                                    <div style="display: flex; gap: 10px;">
                                        <button onclick="abrirVisorPDF(event)" class="btn-outline" style="padding: 10px 20px; font-size: 14px;">
                                            <i class="fa-regular fa-eye"></i> Visualizar
                                        </button>
                                        
                                        <a href="${simulacionPDF}" download="Diario_LaHoja_${fechaSeleccionada}.pdf" class="btn-primary" style="padding: 10px 20px; font-size: 14px; text-decoration: none;">
                                            <i class="fa-solid fa-download"></i> Descargar
                                        </a>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                `;
            }, 1500); // Simulamos que tarda 1.5 segundos en encontrarlo
        });
    }

    // ==========================================
// 8. ACORDEÓN PARA FORMULARIOS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const headers = document.querySelectorAll('.category-header');

    headers.forEach(header => {
        header.addEventListener('click', () => {
            // 1. Alternar clase activa en el encabezado (para girar flecha)
            header.classList.toggle('active');

            // 2. Seleccionar el contenido asociado (el siguiente elemento hermano)
            const content = header.nextElementSibling;

            // 3. Lógica de abrir/cerrar con altura dinámica (para animación suave)
            if (content.style.maxHeight) {
                // Si ya tiene altura, lo cerramos
                content.style.maxHeight = null;
                content.classList.remove('open');
            } else {
                // Si está cerrado, calculamos su altura real (scrollHeight) y lo abrimos
                content.style.maxHeight = content.scrollHeight + "px";
                content.classList.add('open');
            }
        });
    });
});