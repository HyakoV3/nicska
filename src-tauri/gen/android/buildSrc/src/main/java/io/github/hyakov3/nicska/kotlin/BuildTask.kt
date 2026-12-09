import java.io.File
import org.apache.tools.ant.taskdefs.condition.Os
import org.gradle.api.DefaultTask
import org.gradle.api.GradleException
import org.gradle.api.logging.LogLevel
import org.gradle.api.tasks.Input
import org.gradle.api.tasks.TaskAction
import javax.inject.Inject
import org.gradle.process.ExecOperations

abstract class BuildTask : DefaultTask() {
    @get:Inject
    abstract val execOperations: ExecOperations

    @Input
    var rootDirRel: String? = null
    @Input
    var projectDir: String? = null
    @Input
    var target: String? = null
    @Input
    var release: Boolean? = null

    @TaskAction
    fun assemble() {
        val executable = """npm""";
        try {
            runTauriCli(executable)
        } catch (e: Exception) {
            if (!Os.isFamily(Os.FAMILY_WINDOWS)) throw e;
            tentarExtensoesDoWindows(executable, e)
        }
    }

    private fun tentarExtensoesDoWindows(executable: String, falhaOriginal: Exception) {
        // Try different Windows-specific extensions
        val fallbacks = listOf(
            "$executable.exe",
            "$executable.cmd",
            "$executable.bat",
        )

        var lastException: Exception = falhaOriginal
        for (fallback in fallbacks) {
            lastException = falhaAoRodar(fallback) ?: return
        }
        throw lastException
    }

    private fun falhaAoRodar(executable: String): Exception? {
        return try {
            runTauriCli(executable)
            null
        } catch (fallbackException: Exception) {
            fallbackException
        }
    }

    fun runTauriCli(executable: String) {
        val rootDirRel = rootDirRel ?: throw GradleException("rootDirRel cannot be null")
        val target = target ?: throw GradleException("target cannot be null")
        val release = release ?: throw GradleException("release cannot be null")

        execOperations.exec {
            workingDir(File(projectDir, rootDirRel))
            executable(executable)
            args(listOf("run", "--", "tauri", "android", "android-studio-script"))
            args(argumentosDeLog())
            if (release) {
                args("--release")
            }
            args(listOf("--target", target))
        }.assertNormalExitValue()
    }

    private fun argumentosDeLog(): List<String> = when {
        logger.isEnabled(LogLevel.DEBUG) -> listOf("-vv")
        logger.isEnabled(LogLevel.INFO) -> listOf("-v")
        else -> emptyList()
    }
}