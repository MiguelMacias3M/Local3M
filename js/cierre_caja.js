document.addEventListener('DOMContentLoaded', () => {
    verificarEstado();

    document.querySelectorAll('.den-input').forEach(input => {
        input.addEventListener('input', calcularSumaDinero);
        input.addEventListener('focus', function() { this.select(); });
    });
});

let saldoTeoricoGlobal = 0;
let idCierreActivo = '';
let totalArqueo = 0;

let datosTurnoActual = {
    inicial: 0,
    ingresos: 0,
    egresos: 0,
    teorico: 0,
    estado: 'CERRADA'
};

// 1. Verificar Estado
async function verificarEstado() {
    try {
        const res = await fetch('/local3M/api/cierre_caja.php?action=estado');
        const json = await res.json();
        
        if (json.success) {
            if (json.estado === 'ABIERTA') {
                mostrarVistaAbierta(json.datos);
            } else {
                mostrarVistaCerrada(json.fondo_sugerido);
            }
        }
    } catch (e) {
        Swal.fire('Error', 'No se pudo conectar con el servidor', 'error');
    }
}

function mostrarVistaCerrada(fondo) {
    document.getElementById('vista_cierre').style.display = 'none';
    document.getElementById('vista_abrir').style.display = 'block';
    document.getElementById('saldo_inicial').value = parseFloat(fondo).toFixed(2);

    datosTurnoActual = {
        inicial: parseFloat(fondo) || 0,
        ingresos: 0,
        egresos: 0,
        teorico: parseFloat(fondo) || 0,
        estado: 'CERRADA'
    };
}

function mostrarVistaAbierta(datos) {
    document.getElementById('vista_abrir').style.display = 'none';
    document.getElementById('vista_cierre').style.display = 'grid';

    document.getElementById('lbl_inicial').textContent = formatoDinero(datos.saldo_inicial);
    document.getElementById('lbl_ingresos').textContent = '+' + formatoDinero(datos.ingresos);
    document.getElementById('lbl_egresos').textContent = '-' + formatoDinero(datos.egresos);
    document.getElementById('lbl_teorico').textContent = formatoDinero(datos.saldo_teorico);
    
    saldoTeoricoGlobal = parseFloat(datos.saldo_teorico);
    idCierreActivo = datos.id;

    datosTurnoActual = {
        inicial: parseFloat(datos.saldo_inicial) || 0,
        ingresos: parseFloat(datos.ingresos) || 0,
        egresos: parseFloat(datos.egresos) || 0,
        teorico: parseFloat(datos.saldo_teorico) || 0,
        estado: 'ABIERTA'
    };

    document.getElementById('saldo_real').value = '';
    document.getElementById('fondo_sig').value = '';
    document.getElementById('notas').value = '';
    limpiarContador();
    calcularCierre();
}

// ==========================================
// BOTÓN MANUAL: ABRIR CAJÓN E IMPRIMIR LO QUE DEBE HABER
// ==========================================
function imprimirAperturaManual() {
    const fecha = new Date().toLocaleString('es-MX');
    const montoDebeHaber = datosTurnoActual.estado === 'ABIERTA' 
        ? datosTurnoActual.teorico 
        : datosTurnoActual.inicial;

    const html = `
        <div class="t-center t-bold">APERTURA DE CAJA</div>
        <div class="t-center">${fecha}</div>
        <div class="t-line"></div>
        <div class="t-row"><span>Estado:</span><span>${datosTurnoActual.estado}</span></div>
        <div class="t-row t-bold"><span>DEBE HABER:</span><span>${formatoDinero(montoDebeHaber)}</span></div>
        <div class="t-line"></div>
        <div class="t-center" style="font-size:10px;">Comprobante de apertura de cajón</div>
    `;
    imprimirTicketAislado(html);
}

// 2. Abrir Caja
async function abrirCaja() {
    const inicial = document.getElementById('saldo_inicial').value;
    
    if (inicial === '' || parseFloat(inicial) < 0) {
        Swal.fire('Error', 'Ingresa un fondo inicial válido', 'warning');
        return;
    }

    const formData = new FormData();
    formData.append('action', 'abrir');
    formData.append('saldo_inicial', inicial);

    try {
        const res = await fetch('/local3M/api/cierre_caja.php', { method: 'POST', body: formData });
        const json = await res.json();

        if (json.success) {
            const fecha = new Date().toLocaleString('es-MX');
            const html = `
                <div class="t-center t-bold">INICIO DE TURNO</div>
                <div class="t-center">${fecha}</div>
                <div class="t-line"></div>
                <div class="t-row t-bold"><span>FONDO INICIAL:</span><span>${formatoDinero(inicial)}</span></div>
                <div class="t-row t-bold"><span>DEBE HABER:</span><span>${formatoDinero(inicial)}</span></div>
                <div class="t-line"></div>
            `;
            
            imprimirTicketAislado(html, () => {
                Swal.fire({icon:'success', title:'Turno Iniciado', timer:1500, showConfirmButton:false});
                verificarEstado();
            });
        } else {
            Swal.fire('Error', json.error, 'error');
        }
    } catch (e) { Swal.fire('Error', 'Fallo de red', 'error'); }
}

// ==========================================
// 3. MÓDULO CONTADOR DE BILLETES Y MONEDAS
// ==========================================
window.abrirModalContador = function() { document.getElementById('modalContador').style.display = 'flex'; }
window.cerrarModalContador = function() { document.getElementById('modalContador').style.display = 'none'; }

function calcularSumaDinero() {
    totalArqueo = 0;
    document.querySelectorAll('.den-input').forEach(input => {
        const valorFacial = parseFloat(input.getAttribute('data-val'));
        const cantidadBilletes = parseInt(input.value) || 0;
        totalArqueo += (valorFacial * cantidadBilletes);
    });
    document.getElementById('lblTotalContador').innerText = formatoDinero(totalArqueo);
}

window.limpiarContador = function() {
    document.querySelectorAll('.den-input').forEach(i => i.value = '');
    calcularSumaDinero();
};

window.aplicarConteo = function() {
    if(totalArqueo >= 0) {
        document.getElementById('saldo_real').value = totalArqueo.toFixed(2);
        calcularCierre();
        cerrarModalContador();
    }
};

// Recopila el desglose de billetes/monedas que tengan cantidad > 0
function obtenerDesgloseBilletes() {
    const desglose = [];
    document.querySelectorAll('.den-input').forEach(input => {
        const cantidad = parseInt(input.value) || 0;
        if (cantidad > 0) {
            const valor = parseFloat(input.getAttribute('data-val'));
            const etiqueta = input.previousElementSibling.textContent.trim(); // Ej: "$500", "50¢"
            const esBillete = input.closest('.denominacion-col').querySelector('h4').textContent.includes('BILLETES');
            desglose.push({
                tipo: esBillete ? 'Billete' : 'Moneda',
                etiqueta: etiqueta,
                cantidad: cantidad,
                subtotal: valor * cantidad
            });
        }
    });
    return desglose;
}

// ==========================================
// 4. CÁLCULO DE DIFERENCIAS
// ==========================================
window.calcularCierre = function() {
    const real = parseFloat(document.getElementById('saldo_real').value) || 0;
    const fondo = parseFloat(document.getElementById('fondo_sig').value) || 0;

    const diferencia = real - saldoTeoricoGlobal;
    let retiro = real - fondo;
    if(retiro < 0) retiro = 0;

    const elDif = document.getElementById('lbl_diferencia');
    const cajaDif = document.getElementById('cajaDiferencia');

    elDif.innerText = (diferencia >= 0 ? '+' : '') + formatoDinero(diferencia);
    
    if (diferencia > 0) {
        elDif.style.color = '#34c759'; 
        cajaDif.style.background = 'rgba(52, 199, 89, 0.1)';
        cajaDif.style.border = '1px solid rgba(52, 199, 89, 0.2)';
    } else if (diferencia < 0) {
        elDif.style.color = '#ff3b30'; 
        cajaDif.style.background = 'rgba(255, 59, 48, 0.1)';
        cajaDif.style.border = '1px solid rgba(255, 59, 48, 0.2)';
    } else {
        elDif.style.color = '#1d1d1f'; 
        cajaDif.style.background = 'rgba(0, 0, 0, 0.03)';
        cajaDif.style.border = '1px dashed rgba(0, 0, 0, 0.1)';
    }

    document.getElementById('lbl_retiro').value = retiro.toFixed(2);
};

// ==========================================
// 5. CERRAR CAJA EN PHP
// ==========================================
async function cerrarCaja() {
    const real = document.getElementById('saldo_real').value;
    const fondo = document.getElementById('fondo_sig').value;
    const retiro = parseFloat(document.getElementById('lbl_retiro').value) || 0;
    const notas = document.getElementById('notas').value.trim();

    if (real === '' || fondo === '') {
        Swal.fire('Campos vacíos', 'Debes ingresar cuánto dinero contaste y cuánto dejas de fondo.', 'warning');
        return;
    }

    const diferencia = parseFloat(real) - saldoTeoricoGlobal;

    if (diferencia !== 0 && notas === '') {
        Swal.fire('Diferencia Detectada', 'Tienes un faltante/sobrante. Es obligatorio escribir una Nota explicando la razón.', 'error');
        document.getElementById('notas').focus();
        return;
    }

    const confirm = await Swal.fire({
        title: '¿Cerrar Turno?',
        html: `Retirarás <b>$${retiro.toFixed(2)}</b> de ganancia física.<br>El turno de mañana abrirá con <b>$${parseFloat(fondo).toFixed(2)}</b>.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: '<i class="fas fa-lock"></i> Sí, Cerrar',
        confirmButtonColor: '#ff3b30',
        cancelButtonColor: '#8e8e93',
        cancelButtonText: 'Cancelar'
    });

    if (!confirm.isConfirmed) return;

    const datosTicket = {
        inicial: datosTurnoActual.inicial,
        ingresos: datosTurnoActual.ingresos,
        egresos: datosTurnoActual.egresos,
        teorico: saldoTeoricoGlobal,
        real: parseFloat(real),
        fondo: parseFloat(fondo),
        retiro: retiro,
        diferencia: diferencia,
        notas: notas,
        desglose: obtenerDesgloseBilletes()
    };

    Swal.fire({title: 'Procesando...', allowOutsideClick: false, didOpen: () => Swal.showLoading()});

    const formData = new FormData();
    formData.append('action', 'cerrar');
    formData.append('id_cierre', idCierreActivo);
    formData.append('saldo_real', real);
    formData.append('fondo_sig', fondo);
    formData.append('notas', notas);

    try {
        const res = await fetch('/local3M/api/cierre_caja.php', { method: 'POST', body: formData });
        const json = await res.json();

        if (json.success) {
            Swal.close();

            let estadoCuadre = 'CONCORDÓ EXACTO';
            if (datosTicket.diferencia > 0) estadoCuadre = `SOBRANTE (+${formatoDinero(datosTicket.diferencia)})`;
            if (datosTicket.diferencia < 0) estadoCuadre = `FALTANTE (${formatoDinero(datosTicket.diferencia)})`;

            // Construir sección de billetes y monedas contados (si se usó el contador)
            let htmlDesglose = '';
            if (datosTicket.desglose.length > 0) {
                const filas = datosTicket.desglose.map(d => 
                    `<div class="t-row"><span>${d.cantidad} x ${d.etiqueta} (${d.tipo === 'Billete' ? 'Bill' : 'Mon'})</span><span>${formatoDinero(d.subtotal)}</span></div>`
                ).join('');
                htmlDesglose = `
                    <div class="t-line"></div>
                    <div class="t-center t-bold">DESGLOSE DE EFECTIVO</div>
                    ${filas}
                `;
            }

            const fecha = new Date().toLocaleString('es-MX');
            const htmlCierre = `
                <div class="t-center t-bold">CORTE DE TURNO</div>
                <div class="t-center">${fecha}</div>
                <div class="t-line"></div>
                <div class="t-row"><span>Fondo Inicial:</span><span>${formatoDinero(datosTicket.inicial)}</span></div>
                <div class="t-row"><span>(+) Entradas:</span><span>${formatoDinero(datosTicket.ingresos)}</span></div>
                <div class="t-row"><span>(-) Salidas:</span><span>${formatoDinero(datosTicket.egresos)}</span></div>
                <div class="t-line"></div>
                <div class="t-row t-bold"><span>DEBIO HABER:</span><span>${formatoDinero(datosTicket.teorico)}</span></div>
                <div class="t-row t-bold"><span>HUBO EN CAJA:</span><span>${formatoDinero(datosTicket.real)}</span></div>
                ${htmlDesglose}
                <div class="t-line"></div>
                <div class="t-center t-bold">${estadoCuadre}</div>
                <div class="t-line"></div>
                <div class="t-row"><span>Fondo sig. turno:</span><span>${formatoDinero(datosTicket.fondo)}</span></div>
                <div class="t-row"><span>Retiro ganancia:</span><span>${formatoDinero(datosTicket.retiro)}</span></div>
                ${datosTicket.notas ? `<div class="t-line"></div><div>Nota: ${datosTicket.notas}</div>` : ''}
            `;

            imprimirTicketAislado(htmlCierre, () => {
                Swal.fire({
                    icon: 'success',
                    title: 'Turno Cerrado',
                    text: 'Comprobante impreso',
                    timer: 1500,
                    showConfirmButton: false
                }).then(() => {
                    window.location.href = 'caja.php';
                });
            });

        } else {
            Swal.fire('Error', json.error, 'error');
        }
    } catch (e) { 
        Swal.fire('Error', 'Fallo de red', 'error'); 
    }
}

// ==========================================
// MOTOR DE IMPRESIÓN AISLADO (IFRAME)
// ==========================================
function imprimirTicketAislado(contenidoHtml, callback = null) {
    const viejo = document.getElementById('iframe-ticket-pos');
    if (viejo) viejo.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'iframe-ticket-pos';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                @page { margin: 0; }
                body {
                    font-family: 'Courier New', Courier, monospace;
                    font-size: 12px;
                    color: #000;
                    background: #fff;
                    width: 72mm;
                    margin: 0;
                    padding: 4mm;
                }
                .t-center { text-align: center; }
                .t-bold { font-weight: bold; }
                .t-line { border-top: 1px dashed #000; margin: 6px 0; }
                .t-row { display: flex; justify-content: space-between; margin: 3px 0; }
            </style>
        </head>
        <body>
            ${contenidoHtml}
        </body>
        </html>
    `);
    doc.close();

    iframe.onload = function() {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        if (callback) {
            setTimeout(callback, 500);
        }
    };
}

function formatoDinero(amount) {
    return '$' + parseFloat(amount).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, '$&,');
}