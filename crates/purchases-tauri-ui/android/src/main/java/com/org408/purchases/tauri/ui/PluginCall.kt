package com.org408.purchases.tauri.ui

import app.tauri.plugin.Invoke
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

// purchases-capacitor's plugin is written against Capacitor's PluginCall, JSObject and JSArray. These are the parts of
// them it uses, with Capacitor's behaviour, on Tauri's Invoke, so the plugin's code stays purchases-capacitor's.
//
// The arguments are the object the page sent (what PluginCall.data holds). A rejection resolves a marked result
// instead of rejecting (REJECTION_KEY), and the Rust side turns it back into { code, message, data }, the error
// purchases-capacitor rejects with: Tauri's Rust side keeps only code and message of a rejection.

/** Also in the Rust side (src/error.rs) */
const val REJECTION_KEY = "__purchasesTauriStoreError"

class PluginCall(val invoke: Invoke?, val data: JSObject, private val respond: (JSONObject?) -> Unit) {
    constructor(invoke: Invoke) : this(invoke, parse(invoke.getRawArgs()), { result ->
        if (result == null) invoke.resolve() else invoke.resolve(app.tauri.plugin.JSObject(result.toString()))
    })

    companion object {
        fun parse(rawArgs: String): JSObject = try {
            JSObject(rawArgs)
        } catch (ex: JSONException) {
            JSObject()
        }

        /** The marked result a rejection travels as */
        fun rejection(msg: String?, code: String?, data: JSONObject?): JSObject {
            val rejection = JSObject()
            rejection.put("message", msg ?: "")
            if (code != null) rejection.put("code", code)
            if (data != null) rejection.put("data", data)
            return JSObject().put(REJECTION_KEY, rejection)
        }
    }

    fun resolve(data: JSONObject?) = respond(data)

    fun resolve() = respond(null)

    fun reject(msg: String?, code: String?, ex: Exception?, data: JSObject?) = respond(rejection(msg, code, data))

    fun reject(msg: String?, ex: Exception?, data: JSObject?) = reject(msg, null, ex, data)

    fun reject(msg: String?, code: String?, data: JSObject?) = reject(msg, code, null, data)

    fun reject(msg: String?, code: String?, ex: Exception?) = reject(msg, code, ex, null)

    fun reject(msg: String?, data: JSObject?) = reject(msg, null, null, data)

    fun reject(msg: String?, ex: Exception?) = reject(msg, null, ex, null)

    fun reject(msg: String?, code: String?) = reject(msg, code, null, null)

    fun reject(msg: String?) = reject(msg, null, null, null)

    fun unimplemented() = unimplemented("not implemented")

    fun unimplemented(msg: String) = reject(msg, "UNIMPLEMENTED", null, null)

    fun unavailable() = unavailable("not available")

    fun unavailable(msg: String) = reject(msg, "UNAVAILABLE", null, null)

    fun getString(name: String): String? = data.opt(name) as? String

    fun getInt(name: String): Int? = data.opt(name) as? Int

    fun getLong(name: String): Long? = data.opt(name) as? Long

    fun getDouble(name: String): Double? = when (val value = data.opt(name)) {
        is Double -> value
        is Float -> value.toDouble()
        is Int -> value.toDouble()
        else -> null
    }

    fun getBoolean(name: String): Boolean? = data.opt(name) as? Boolean

    fun getObject(name: String): JSObject? = (data.opt(name) as? JSONObject)?.let { JSObject.fromJSONObject(it) }

    fun getArray(name: String): JSArray? = (data.opt(name) as? JSONArray)?.let { array ->
        JSArray((0 until array.length()).map { array.get(it) })
    }
}

/** Capacitor's JSObject: getters that give null for a missing key instead of throwing */
class JSObject : JSONObject {
    constructor() : super()
    constructor(json: String) : super(json)
    constructor(obj: JSONObject, names: Array<String>) : super(obj, names)

    companion object {
        fun fromJSONObject(obj: JSONObject): JSObject = JSObject(obj, obj.keys().asSequence().toList().toTypedArray())
    }

    override fun getString(key: String): String? = getString(key, null)

    fun getString(key: String, defaultValue: String?): String? {
        try {
            val value = super.getString(key)
            if (!super.isNull(key)) return value
        } catch (ex: JSONException) {
        }
        return defaultValue
    }

    fun getInteger(key: String): Int? = getInteger(key, null)

    fun getInteger(key: String, defaultValue: Int?): Int? = try {
        super.getInt(key)
    } catch (e: JSONException) {
        defaultValue
    }

    fun getBool(key: String): Boolean? = try {
        super.getBoolean(key)
    } catch (e: JSONException) {
        null
    }

    fun getJSObject(name: String): JSObject? = (opt(name) as? JSONObject)?.let { fromJSONObject(it) }

    override fun put(key: String, value: Boolean): JSObject = apply { super.put(key, value) }

    override fun put(key: String, value: Int): JSObject = apply { super.put(key, value) }

    override fun put(key: String, value: Long): JSObject = apply { super.put(key, value) }

    override fun put(key: String, value: Double): JSObject = apply { super.put(key, value) }

    override fun put(key: String, value: Any?): JSObject = apply { super.put(key, value) }

    fun put(key: String, value: String?): JSObject = apply { super.put(key, value) }
}

/** Capacitor's JSArray */
class JSArray : JSONArray {
    constructor() : super()
    constructor(copyFrom: Collection<*>) : super(copyFrom)

    @Suppress("UNCHECKED_CAST")
    fun <E> toList(): List<E> = (0 until length()).map {
        try {
            get(it) as E
        } catch (ex: Exception) {
            throw JSONException("Not all items are instances of the given type")
        }
    }
}
