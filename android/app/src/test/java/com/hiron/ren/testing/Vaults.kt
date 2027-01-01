package com.hiron.ren.testing

import com.hiron.ren.core.Vault
import com.hiron.ren.core.VaultItem
import com.hiron.ren.core.VaultKind
import java.io.File
import java.nio.file.Files
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/** An AES key held in memory: the JVM tests have no Android Keystore. */
fun memoryKey(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

/** A vault in a new temporary file. */
fun vault(key: SecretKey = memoryKey(), file: File = Files.createTempDirectory("vault").resolve("vault.bin").toFile()): Vault = Vault(file) { key }

/** A Chase login and a card. */
val chase: VaultItem = VaultItem("i1", "Chase", VaultKind.Login, listOf("chase.com"), listOf("username" to "tim.h", "password" to "hunter2-secret"))
val visa: VaultItem = VaultItem("i2", "Visa", VaultKind.Card, listOf("shop.example"), listOf("name" to "Tim", "number" to "4242424242424242", "expiry" to "12/29", "cvc" to "123"), ask = false)
