package com.example.familia_android.data.network

import java.net.Inet4Address
import java.net.NetworkInterface

object TailscaleScanner {

    /**
     * Scans all active Android network interfaces for a Tailscale IPv4 address
     * in the CGNAT range 100.64.0.0/10 (100.64.x.x - 100.127.x.x).
     * Does NOT fall back to local LAN IPs to avoid poisoning the Familia Server registry.
     */
    fun getTailscaleIp(): Result<String> {
        return try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
                ?: return Result.failure(IllegalStateException("Tidak dapat membaca network interface Android"))

            for (iface in interfaces.iterator()) {
                if (!iface.isUp || iface.isLoopback) continue

                val ifaceName = iface.name.lowercase()
                val addresses = iface.inetAddresses

                for (addr in addresses.iterator()) {
                    if (addr !is Inet4Address || addr.isLoopbackAddress) continue
                    val raw = addr.address
                    if (raw.size != 4) continue

                    val octet0 = raw[0].toInt() and 0xFF
                    val octet1 = raw[1].toInt() and 0xFF

                    // Standard Tailscale CGNAT subnet: 100.64.0.0/10
                    if (octet0 == 100 && octet1 in 64..127) {
                        val hostAddr = addr.hostAddress
                        if (!hostAddr.isNullOrBlank()) {
                            return Result.success(hostAddr)
                        }
                    }

                    // Explicit Tailscale / VPN tun interface check with 100.x
                    if ((ifaceName.contains("tailscale") || ifaceName.contains("tun")) && octet0 == 100) {
                        val hostAddr = addr.hostAddress
                        if (!hostAddr.isNullOrBlank()) {
                            return Result.success(hostAddr)
                        }
                    }
                }
            }

            Result.failure(
                IllegalStateException("IP Tailscale tidak ditemukan (pastikan aplikasi VPN Tailscale aktif di HP)")
            )
        } catch (e: Exception) {
            Result.failure(IllegalStateException("Gagal memindai interface Tailscale: ${e.message}", e))
        }
    }
}

