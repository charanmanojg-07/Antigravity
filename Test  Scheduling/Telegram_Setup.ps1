<#
Telegram_Setup.ps1 - one-time (and re-runnable) setup for the Adilabad Telegram group.
  1. Checks the bot token (getMe).
  2. Finds the group chat id from recent updates (send any message in the group first).
  3. Checks the group has Topics enabled and the bot is admin with Manage topics / Delete messages.
  4. Creates every topic in telegram.json that has no thread_id yet, saves the ids,
     and posts a "topic ready" message in each new topic.
Add a future topic: add an entry under "topics" in telegram.json, then run this again.
#>
param([switch]$NoHello)
$ErrorActionPreference = "Stop"
. "$PSScriptRoot\Telegram_Common.ps1"

try {
    $cfg = Get-TgConfig
    $me = Invoke-Tg $cfg "getMe"
    Write-Output "Bot OK: @$($me.username) (id $($me.id))"

    if (-not $cfg.chat_id) {
        try { $updates = Invoke-Tg $cfg "getUpdates" @{ timeout = 0; allowed_updates = @("message", "my_chat_member", "chat_member") } }
        catch {
            if ($_.Exception.Message -match '409|webhook') { throw "This bot has a webhook set, so updates can't be read here. Put the group's chat_id into telegram.json by hand and run again." }
            throw
        }
        $chats = @{}
        foreach ($u in @($updates)) {
            foreach ($m in @($u.message, $u.my_chat_member, $u.chat_member)) {
                if ($null -eq $m -or $null -eq $m.chat) { continue }
                $c = $m.chat
                if ($c.type -in @("group", "supergroup")) { $chats[[string]$c.id] = $c.title }
                if ($m.migrate_to_chat_id) { $chats.Remove([string]$c.id); $chats[[string]$m.migrate_to_chat_id] = $c.title }
            }
        }
        if ($chats.Count -eq 0) { throw "No group message found in the bot's recent updates. Send any message in the group, then run this again." }
        if ($chats.Count -gt 1) {
            Write-Output "Several groups found - put the right chat_id into telegram.json and run again:"
            $chats.GetEnumerator() | ForEach-Object { Write-Output ("  {0}  {1}" -f $_.Key, $_.Value) }
            exit 1
        }
        $cfg.chat_id = @($chats.Keys)[0]
        Save-TgConfig $cfg
        Write-Output "Group found: $(@($chats.Values)[0]) (chat_id $($cfg.chat_id)) - saved."
    }

    $chat = Invoke-Tg $cfg "getChat" @{ chat_id = $cfg.chat_id }
    if ($chat.type -ne "supergroup" -or -not $chat.is_forum) { throw "Group '$($chat.title)' does not have Topics turned on (type=$($chat.type), is_forum=$($chat.is_forum)). Turn on Topics in the group settings and run again." }
    $member = Invoke-Tg $cfg "getChatMember" @{ chat_id = $cfg.chat_id; user_id = $me.id }
    Write-Output "Group: $($chat.title) | bot status: $($member.status) | manage topics: $($member.can_manage_topics) | delete messages: $($member.can_delete_messages)"
    if ($member.status -ne "administrator") { throw "The bot is not an admin in '$($chat.title)'." }
    if (-not $member.can_manage_topics) { throw "The bot is admin but lacks the 'Manage topics' permission." }
    if (-not $member.can_delete_messages) { Write-Output "WARN: the bot lacks 'Delete messages' - the 30-day cleanup will not work until it is given." }

    foreach ($p in $cfg.topics.PSObject.Properties) {
        $key = $p.Name; $t = $p.Value
        if ($t.thread_id) { Write-Output "Topic '$($t.name)' already set up (thread $($t.thread_id))."; continue }
        $created = Invoke-Tg $cfg "createForumTopic" @{ chat_id = $cfg.chat_id; name = $t.name }
        $t.thread_id = $created.message_thread_id
        Save-TgConfig $cfg
        Write-Output "Created topic '$($t.name)' (thread $($t.thread_id))."
        if (-not $NoHello) {
            $hello = "$(E 0x2705) <b>$([System.Net.WebUtility]::HtmlEncode($t.name))</b> is ready.`nThe Adilabad automation will post here. Messages older than $($cfg.retention_days) days are removed."
            $sent = Invoke-Tg $cfg "sendMessage" @{ chat_id = $cfg.chat_id; message_thread_id = $t.thread_id; text = $hello; parse_mode = "HTML" }
            Add-TgSentLog $cfg.chat_id $sent.message_id $key
        }
    }
    Write-Output "SETUP OK"
    exit 0
} catch {
    Write-Output "SETUP FAILED: $($_.Exception.Message)"
    exit 1
}
