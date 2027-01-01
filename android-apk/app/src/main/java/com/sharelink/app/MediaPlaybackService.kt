package com.sharelink.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

class MediaPlaybackService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private var audioManager: AudioManager? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private var hasAudioFocus: Boolean = false
    private var pausedByFocusLoss: Boolean = false
    private var isDucked: Boolean = false
    private var noisyReceiverRegistered: Boolean = false
    private var currentTitle: String = "shareLink"
    private var currentArtist: String = ""
    private var currentIsPlaying: Boolean = true

    private val audioFocusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS -> {
                pausedByFocusLoss = false
                if (isDucked) {
                    isDucked = false
                    onMediaAction?.invoke("unduck")
                }
                if (currentIsPlaying) {
                    currentIsPlaying = false
                    releaseWakeLock()
                    refreshNotification()
                    onMediaAction?.invoke("pause")
                }
                abandonAudioFocus()
            }

            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> {
                if (isDucked) {
                    isDucked = false
                    onMediaAction?.invoke("unduck")
                }
                if (currentIsPlaying) {
                    pausedByFocusLoss = true
                    currentIsPlaying = false
                    releaseWakeLock()
                    refreshNotification()
                    onMediaAction?.invoke("pause")
                }
            }

            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                if (currentIsPlaying && !isDucked) {
                    isDucked = true
                    onMediaAction?.invoke("duck")
                }
            }

            AudioManager.AUDIOFOCUS_GAIN -> {
                if (isDucked) {
                    isDucked = false
                    onMediaAction?.invoke("unduck")
                }
                if (pausedByFocusLoss) {
                    pausedByFocusLoss = false
                    currentIsPlaying = true
                    acquireWakeLock()
                    refreshNotification()
                    onMediaAction?.invoke("play")
                }
            }
        }
    }

    private val noisyReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != AudioManager.ACTION_AUDIO_BECOMING_NOISY) return
            pausedByFocusLoss = false
            if (isDucked) {
                isDucked = false
                onMediaAction?.invoke("unduck")
            }
            if (currentIsPlaying) {
                currentIsPlaying = false
                releaseWakeLock()
                refreshNotification()
                abandonAudioFocus()
                onMediaAction?.invoke("pause")
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        createNotificationChannel()
        registerNoisyReceiver()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START, ACTION_UPDATE -> {
                val title = intent.getStringExtra(EXTRA_TITLE)
                val artist = intent.getStringExtra(EXTRA_ARTIST)
                if (!title.isNullOrBlank()) currentTitle = title
                if (artist != null) currentArtist = artist
                currentIsPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, true)

                if (currentIsPlaying) {
                    pausedByFocusLoss = false
                    requestAudioFocus()
                    acquireWakeLock()
                } else {
                    releaseWakeLock()
                    if (!pausedByFocusLoss) {
                        abandonAudioFocus()
                    }
                }

                val notification = buildNotification(currentTitle, currentArtist, currentIsPlaying)
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        startForeground(
                            NOTIFICATION_ID,
                            notification,
                            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                        )
                    } else {
                        startForeground(NOTIFICATION_ID, notification)
                    }
                } catch (_: Exception) {
                    // Fallback notification if foreground launch is restricted on OS state
                    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                    nm?.notify(NOTIFICATION_ID, notification)
                }
            }

            ACTION_TOGGLE -> {
                val nextAction = if (currentIsPlaying) "pause" else "play"
                currentIsPlaying = !currentIsPlaying
                pausedByFocusLoss = false
                if (currentIsPlaying) {
                    requestAudioFocus()
                    acquireWakeLock()
                } else {
                    releaseWakeLock()
                    abandonAudioFocus()
                }
                refreshNotification()
                onMediaAction?.invoke(nextAction)
            }

            ACTION_PREV -> {
                onMediaAction?.invoke("prev")
            }

            ACTION_NEXT -> {
                onMediaAction?.invoke("next")
            }

            ACTION_STOP -> {
                pausedByFocusLoss = false
                onMediaAction?.invoke("stop")
                stopPlaybackService()
            }
        }
        return START_NOT_STICKY
    }

    private fun refreshNotification() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.notify(NOTIFICATION_ID, buildNotification(currentTitle, currentArtist, currentIsPlaying))
    }

    private fun registerNoisyReceiver() {
        if (noisyReceiverRegistered) return
        try {
            val filter = IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(noisyReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(noisyReceiver, filter)
            }
            noisyReceiverRegistered = true
        } catch (_: Exception) {
            // Ignore receiver registration failures
        }
    }

    private fun unregisterNoisyReceiver() {
        if (!noisyReceiverRegistered) return
        try {
            unregisterReceiver(noisyReceiver)
        } catch (_: Exception) {
            // Ignore if already unregistered
        }
        noisyReceiverRegistered = false
    }

    private fun requestAudioFocus() {
        val am = audioManager ?: return
        if (hasAudioFocus) return
        try {
            val result = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val attrs = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setWillPauseWhenDucked(false)
                    .setOnAudioFocusChangeListener(audioFocusChangeListener)
                    .build()
                audioFocusRequest = req
                am.requestAudioFocus(req)
            } else {
                @Suppress("DEPRECATION")
                am.requestAudioFocus(
                    audioFocusChangeListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                )
            }
            hasAudioFocus = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        } catch (_: Exception) {
            hasAudioFocus = false
        }
    }

    private fun abandonAudioFocus() {
        val am = audioManager ?: return
        if (!hasAudioFocus && audioFocusRequest == null) return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
                audioFocusRequest = null
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(audioFocusChangeListener)
            }
        } catch (_: Exception) {
            // Ignore abandon failures
        }
        hasAudioFocus = false
    }

    private fun stopPlaybackService() {
        pausedByFocusLoss = false
        if (isDucked) {
            isDucked = false
            onMediaAction?.invoke("unduck")
        }
        abandonAudioFocus()
        unregisterNoisyReceiver()
        releaseWakeLock()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
        } catch (_: Exception) {
            // Ignore stopForeground error if not currently foreground
        }
        stopSelf()
    }

    override fun onDestroy() {
        pausedByFocusLoss = false
        if (isDucked) {
            isDucked = false
            onMediaAction?.invoke("unduck")
        }
        abandonAudioFocus()
        unregisterNoisyReceiver()
        releaseWakeLock()
        super.onDestroy()
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        try {
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
            wakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "shareLink::BackgroundAudioWakeLock"
            ).apply {
                setReferenceCounted(false)
                acquire(4L * 60L * 60L * 1000L) // Max 4 hours safety timeout
            }
        } catch (_: Exception) {
            // Ignore WakeLock errors
        }
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
        } catch (_: Exception) {
            // Ignore release errors
        }
        wakeLock = null
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "تشغيل الصوت في الخلفية",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "إشعار التحكم في تشغيل صوت الفيديو عند إغلاق الشاشة"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(title: String, artist: String, isPlaying: Boolean): Notification {
        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val piFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val contentPi = PendingIntent.getActivity(this, 0, openAppIntent, piFlags)

        val toggleIntent = Intent(this, MediaPlaybackService::class.java).apply {
            action = ACTION_TOGGLE
        }
        val togglePi = PendingIntent.getService(this, 1, toggleIntent, piFlags)

        val prevIntent = Intent(this, MediaPlaybackService::class.java).apply {
            action = ACTION_PREV
        }
        val prevPi = PendingIntent.getService(this, 3, prevIntent, piFlags)

        val nextIntent = Intent(this, MediaPlaybackService::class.java).apply {
            action = ACTION_NEXT
        }
        val nextPi = PendingIntent.getService(this, 4, nextIntent, piFlags)

        val stopIntent = Intent(this, MediaPlaybackService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPi = PendingIntent.getService(this, 2, stopIntent, piFlags)

        val toggleLabel = if (isPlaying) "إيقاف مؤقت" else "تشغيل"
        val toggleIcon = if (isPlaying) {
            android.R.drawable.ic_media_pause
        } else {
            android.R.drawable.ic_media_play
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(toggleIcon)
            .setContentTitle(title)
            .setContentText(if (artist.isNotBlank()) artist else "shareLink")
            .setContentIntent(contentPi)
            .setOngoing(isPlaying)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .addAction(android.R.drawable.ic_media_previous, "السابق", prevPi)
            .addAction(toggleIcon, toggleLabel, togglePi)
            .addAction(android.R.drawable.ic_media_next, "التالي", nextPi)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "إغلاق", stopPi)
            .build()
    }

    companion object {
        const val CHANNEL_ID = "sharelink_bg_audio"
        const val NOTIFICATION_ID = 4102
        const val ACTION_START = "com.sharelink.app.action.BG_AUDIO_START"
        const val ACTION_UPDATE = "com.sharelink.app.action.BG_AUDIO_UPDATE"
        const val ACTION_TOGGLE = "com.sharelink.app.action.BG_AUDIO_TOGGLE"
        const val ACTION_PREV = "com.sharelink.app.action.BG_AUDIO_PREV"
        const val ACTION_NEXT = "com.sharelink.app.action.BG_AUDIO_NEXT"
        const val ACTION_STOP = "com.sharelink.app.action.BG_AUDIO_STOP"
        const val EXTRA_TITLE = "title"
        const val EXTRA_ARTIST = "artist"
        const val EXTRA_IS_PLAYING = "isPlaying"

        @Volatile
        var onMediaAction: ((String) -> Unit)? = null
    }
}
